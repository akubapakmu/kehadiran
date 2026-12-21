import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { normalizeClassId, normalizeEmail, normalizeUsername } from "../../shared/domain.ts";
import {
  CreateStaffInputSchema,
  DateKeySchema,
  type HolidayEntry,
  UpdateSchoolSettingsSchema,
  UpdateStaffInputSchema,
  UpsertHolidayInputSchema,
} from "../../shared/schemas.ts";
import {
  createWorkerFirestore,
  requireAuth,
  requireRole,
  type StoredStaffDoc,
  toStaffProfile,
  type WorkerAppEnv,
} from "../lib/auth.ts";
import { inspectWorkerEnv } from "../lib/env.ts";
import { internalStaffAuthEmail, upsertIdentityToolkitUser } from "../lib/firebase-auth.ts";
import { FirestoreConflictError } from "../lib/firestore.ts";
import { buildR2Key, getCacheControlForPrefix } from "../lib/r2.ts";
import {
  formatSchoolDateKey,
  loadActiveHomeroomAssignments,
  loadSchoolSettings,
} from "../lib/school-data.ts";

const ALLOWED_SCHOOL_ASSET_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/svg+xml",
]);
const MAX_SCHOOL_ASSET_BYTES = 2 * 1024 * 1024;

function formatValidationMessage(issues: ReadonlyArray<{ message?: string }>): string {
  return issues[0]?.message || "Data yang dikirim tidak valid.";
}

function makeAssignmentDocId(academicYear: string, staffUid: string, classId: string): string {
  return `${academicYear.replace("/", "-")}_${classId}_${staffUid.slice(0, 8)}`;
}

export const adminRoutes = new Hono<WorkerAppEnv>()
  .use("*", requireAuth, requireRole("admin"))
  .get("/settings", async (context) => {
    const firestore = createWorkerFirestore(context.env);
    if (!firestore) {
      return context.json({ message: "Koneksi database Firestore belum terkonfigurasi." }, 503);
    }

    const settings = await loadSchoolSettings(firestore);
    return context.json({ settings });
  })
  .put(
    "/settings",
    zValidator("json", UpdateSchoolSettingsSchema, (result, context) => {
      if (!result.success) {
        return context.json({ message: formatValidationMessage(result.error.issues) }, 400);
      }
    }),
    async (context) => {
      const firestore = createWorkerFirestore(context.env);
      if (!firestore) {
        return context.json({ message: "Koneksi database Firestore belum terkonfigurasi." }, 503);
      }

      const current = await loadSchoolSettings(firestore);
      const input = context.req.valid("json");
      const uniqueEffectiveDays = Array.from(new Set(input.effectiveDays));

      const updated = {
        schoolName: input.schoolName,
        timezone: input.timezone,
        lateThresholdTime: input.lateThresholdTime,
        effectiveDays: uniqueEffectiveDays,
        academicYear: input.academicYear,
        logoLandscapeKey:
          input.logoLandscapeKey !== undefined ? input.logoLandscapeKey : current.logoLandscapeKey,
        logoSquareKey:
          input.logoSquareKey !== undefined ? input.logoSquareKey : current.logoSquareKey,
      };

      await firestore.setDocument("settings/school", updated);
      return context.json({ settings: updated });
    },
  )
  .get("/holidays", async (context) => {
    const firestore = createWorkerFirestore(context.env);
    if (!firestore) {
      return context.json({ message: "Koneksi database Firestore belum terkonfigurasi." }, 503);
    }

    const rows = await firestore.runQuery<HolidayEntry>({
      from: [{ collectionId: "schoolDays" }],
      where: {
        fieldFilter: {
          field: { fieldPath: "type" },
          op: "EQUAL",
          value: { stringValue: "holiday" },
        },
      },
    });

    const holidays = rows
      .map((row) => ({
        date: row.data.date ?? row.id,
        name: row.data.name,
        type: "holiday" as const,
        updatedAt: row.data.updatedAt,
        updatedBy: row.data.updatedBy,
      }))
      .sort((a, b) => a.date.localeCompare(b.date));

    return context.json({ holidays });
  })
  .post(
    "/holidays",
    zValidator("json", UpsertHolidayInputSchema, (result, context) => {
      if (!result.success) {
        return context.json({ message: formatValidationMessage(result.error.issues) }, 400);
      }
    }),
    async (context) => {
      const firestore = createWorkerFirestore(context.env);
      if (!firestore) {
        return context.json({ message: "Koneksi database Firestore belum terkonfigurasi." }, 503);
      }

      const authStaff = context.get("authStaff");
      const input = context.req.valid("json");
      const holiday: HolidayEntry = {
        date: input.date,
        name: input.name,
        type: "holiday",
        updatedAt: new Date().toISOString(),
        updatedBy: authStaff.uid,
      };

      await firestore.setDocument(
        `schoolDays/${input.date}`,
        holiday as unknown as Record<string, unknown>,
      );

      return context.json({ holiday }, 201);
    },
  )
  .delete("/holidays/:date", async (context) => {
    const rawDate = context.req.param("date");
    const parsedDate = DateKeySchema.safeParse(rawDate);
    if (!parsedDate.success) {
      return context.json({ message: "Format tanggal hari libur tidak valid." }, 400);
    }

    const firestore = createWorkerFirestore(context.env);
    if (!firestore) {
      return context.json({ message: "Koneksi database Firestore belum terkonfigurasi." }, 503);
    }

    await firestore.deleteDocument(`schoolDays/${parsedDate.data}`);
    return context.json({ ok: true as const, date: parsedDate.data });
  })
  .get("/staff", async (context) => {
    const firestore = createWorkerFirestore(context.env);
    if (!firestore) {
      return context.json({ message: "Koneksi database Firestore belum terkonfigurasi." }, 503);
    }

    const school = await loadSchoolSettings(firestore);
    const [staffRows, activeAssignments] = await Promise.all([
      firestore.runQuery<StoredStaffDoc>({ from: [{ collectionId: "staff" }] }),
      loadActiveHomeroomAssignments(firestore, school.academicYear),
    ]);

    const assignmentByStaffUid = new Map<string, string>();
    for (const assignment of activeAssignments) {
      if (!assignmentByStaffUid.has(assignment.staffUid)) {
        assignmentByStaffUid.set(assignment.staffUid, assignment.className);
      }
    }

    const collator = new Intl.Collator("id", { numeric: true, sensitivity: "base" });
    const staff = staffRows
      .map((row) =>
        toStaffProfile(
          {
            ...row.data,
            uid: row.data.uid ?? row.id,
          },
          assignmentByStaffUid.get(row.data.uid ?? row.id) ?? null,
        ),
      )
      .sort((a, b) => collator.compare(a.name, b.name));

    return context.json({ staff });
  })
  .post(
    "/staff",
    zValidator("json", CreateStaffInputSchema, (result, context) => {
      if (!result.success) {
        return context.json({ message: formatValidationMessage(result.error.issues) }, 400);
      }
    }),
    async (context) => {
      const resolved = inspectWorkerEnv(context.env);
      const firestore = createWorkerFirestore(context.env);
      if (!firestore || !resolved.firebaseProjectId) {
        return context.json({ message: "Koneksi database Firestore belum terkonfigurasi." }, 503);
      }

      const input = context.req.valid("json");
      const username = normalizeUsername(input.username);
      const allowedGoogleEmail = input.allowedGoogleEmail
        ? normalizeEmail(input.allowedGoogleEmail)
        : null;
      const roles = Array.from(new Set(input.roles));
      const hasPassword = input.password.length > 0;
      const homeroomClassName =
        roles.includes("homeroom_teacher") && input.homeroomClassName.trim()
          ? input.homeroomClassName.trim()
          : null;

      // Periksa duplikasi sebelum membuat akun pada Identity Toolkit agar tidak ada akun yatim.
      const [existingUsername, existingEmail] = await Promise.all([
        firestore.getDocument(`staffUsernames/${username}`),
        allowedGoogleEmail
          ? firestore.getDocument(`staffGoogleEmails/${allowedGoogleEmail}`)
          : Promise.resolve({ exists: false, data: null }),
      ]);

      if (existingUsername.exists) {
        return context.json({ message: "Username sudah digunakan oleh staf lain." }, 409);
      }
      if (existingEmail.exists) {
        return context.json(
          { message: "Email Google tersebut sudah ditautkan ke akun staf lain." },
          409,
        );
      }

      const uid = crypto.randomUUID();
      const authEmail = internalStaffAuthEmail(uid);
      const nowIso = new Date().toISOString();

      if (hasPassword) {
        const accessToken = await firestore.getAccessToken();
        await upsertIdentityToolkitUser({
          projectId: resolved.firebaseProjectId,
          accessToken,
          uid,
          email: authEmail,
          password: input.password,
          disabled: !input.active,
          emulatorHost: resolved.firebaseAuthEmulatorHost,
        });
      }

      const school = await loadSchoolSettings(firestore);
      const todayKey = formatSchoolDateKey(new Date(), school.timezone);

      const staffDoc: StoredStaffDoc = {
        uid,
        name: input.name,
        username,
        allowedGoogleEmail,
        hasPassword,
        roles,
        active: input.active,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      try {
        await firestore.runTransaction(async (tx) => {
          const usernameCheck = await tx.get(`staffUsernames/${username}`);
          if (usernameCheck.exists) {
            throw new FirestoreConflictError("Username sudah digunakan oleh staf lain.");
          }
          if (allowedGoogleEmail) {
            const emailCheck = await tx.get(`staffGoogleEmails/${allowedGoogleEmail}`);
            if (emailCheck.exists) {
              throw new FirestoreConflictError(
                "Email Google tersebut sudah ditautkan ke akun staf lain.",
              );
            }
          }

          tx.create(`staffUsernames/${username}`, {
            uid,
            authEmail,
            createdAt: nowIso,
            updatedAt: nowIso,
          });
          if (allowedGoogleEmail) {
            tx.create(`staffGoogleEmails/${allowedGoogleEmail}`, {
              uid,
              email: allowedGoogleEmail,
              updatedAt: nowIso,
            });
          }
          tx.create(`staff/${uid}`, staffDoc as unknown as Record<string, unknown>);

          if (homeroomClassName) {
            const classId = normalizeClassId(homeroomClassName);
            if (classId) {
              const assignmentId = makeAssignmentDocId(school.academicYear, uid, classId);
              tx.set(`classAssignments/${assignmentId}`, {
                id: assignmentId,
                staffUid: uid,
                classId,
                className: homeroomClassName,
                academicYear: school.academicYear,
                startDate: todayKey,
                endDate: null,
                active: true,
              });
            }
          }
        });
      } catch (error) {
        if (error instanceof FirestoreConflictError) {
          return context.json({ message: error.message }, 409);
        }
        throw error;
      }

      return context.json({ staff: toStaffProfile(staffDoc, homeroomClassName) }, 201);
    },
  )
  .patch(
    "/staff/:uid",
    zValidator("json", UpdateStaffInputSchema, (result, context) => {
      if (!result.success) {
        return context.json({ message: formatValidationMessage(result.error.issues) }, 400);
      }
    }),
    async (context) => {
      const targetUid = context.req.param("uid");
      const resolved = inspectWorkerEnv(context.env);
      const firestore = createWorkerFirestore(context.env);
      if (!firestore || !resolved.firebaseProjectId) {
        return context.json({ message: "Koneksi database Firestore belum terkonfigurasi." }, 503);
      }

      const authStaff = context.get("authStaff");
      const existingSnap = await firestore.getDocument<StoredStaffDoc>(`staff/${targetUid}`);
      if (!existingSnap.exists || !existingSnap.data) {
        return context.json({ message: "Akun staf tidak ditemukan." }, 404);
      }

      const current = existingSnap.data;
      const input = context.req.valid("json");

      const nextName = input.name ?? current.name;
      const nextUsername = input.username ? normalizeUsername(input.username) : current.username;
      const nextAllowedEmail =
        input.allowedGoogleEmail !== undefined
          ? input.allowedGoogleEmail
            ? normalizeEmail(input.allowedGoogleEmail)
            : null
          : current.allowedGoogleEmail;
      const nextRoles = input.roles ? Array.from(new Set(input.roles)) : current.roles;
      const nextActive = input.active !== undefined ? input.active : current.active;
      const newPassword = input.password && input.password.length > 0 ? input.password : undefined;
      const nextHasPassword = Boolean(current.hasPassword || newPassword);

      if (!nextHasPassword && !nextAllowedEmail) {
        return context.json(
          {
            message:
              "Akun staf harus memiliki kata sandi atau email Google yang diizinkan agar tetap bisa masuk.",
          },
          400,
        );
      }

      if (targetUid === authStaff.uid && (!nextActive || !nextRoles.includes("admin"))) {
        return context.json(
          {
            message:
              "Admin tidak dapat menonaktifkan akun sendiri atau mencabut peran Admin miliknya sendiri.",
          },
          400,
        );
      }

      const usernameChanged = nextUsername !== current.username;
      const emailChanged = nextAllowedEmail !== current.allowedGoogleEmail;

      if (usernameChanged) {
        const usernameTaken = await firestore.getDocument(`staffUsernames/${nextUsername}`);
        if (usernameTaken.exists) {
          return context.json({ message: "Username baru sudah digunakan oleh staf lain." }, 409);
        }
      }

      if (emailChanged && nextAllowedEmail) {
        const emailTaken = await firestore.getDocument(`staffGoogleEmails/${nextAllowedEmail}`);
        if (emailTaken.exists) {
          return context.json(
            { message: "Email Google tersebut sudah ditautkan ke akun staf lain." },
            409,
          );
        }
      }

      const school = await loadSchoolSettings(firestore);
      const currentAssignments = await loadActiveHomeroomAssignments(
        firestore,
        school.academicYear,
        targetUid,
      );
      const requestedClassName =
        input.homeroomClassName !== undefined
          ? input.homeroomClassName.trim() || null
          : (currentAssignments[0]?.className ?? null);
      const nextHomeroomClassName = nextRoles.includes("homeroom_teacher")
        ? requestedClassName
        : null;

      if (newPassword || (current.hasPassword && nextActive !== current.active)) {
        const accessToken = await firestore.getAccessToken();
        await upsertIdentityToolkitUser({
          projectId: resolved.firebaseProjectId,
          accessToken,
          uid: targetUid,
          email: internalStaffAuthEmail(targetUid),
          password: newPassword,
          disabled: !nextActive,
          emulatorHost: resolved.firebaseAuthEmulatorHost,
        });
      }

      const nowIso = new Date().toISOString();
      const todayKey = formatSchoolDateKey(new Date(), school.timezone);
      const updatedDoc: StoredStaffDoc = {
        uid: targetUid,
        name: nextName,
        username: nextUsername,
        allowedGoogleEmail: nextAllowedEmail,
        hasPassword: nextHasPassword,
        roles: nextRoles,
        active: nextActive,
        createdAt: current.createdAt,
        updatedAt: nowIso,
      };

      try {
        await firestore.runTransaction(async (tx) => {
          if (usernameChanged) {
            const check = await tx.get(`staffUsernames/${nextUsername}`);
            if (check.exists) {
              throw new FirestoreConflictError("Username baru sudah digunakan oleh staf lain.");
            }
            tx.delete(`staffUsernames/${current.username}`);
            tx.create(`staffUsernames/${nextUsername}`, {
              uid: targetUid,
              authEmail: internalStaffAuthEmail(targetUid),
              createdAt: current.createdAt,
              updatedAt: nowIso,
            });
          }

          if (emailChanged) {
            if (nextAllowedEmail) {
              const check = await tx.get(`staffGoogleEmails/${nextAllowedEmail}`);
              if (check.exists) {
                throw new FirestoreConflictError(
                  "Email Google tersebut sudah ditautkan ke akun staf lain.",
                );
              }
            }
            if (current.allowedGoogleEmail) {
              tx.delete(`staffGoogleEmails/${current.allowedGoogleEmail}`);
            }
            if (nextAllowedEmail) {
              tx.create(`staffGoogleEmails/${nextAllowedEmail}`, {
                uid: targetUid,
                email: nextAllowedEmail,
                updatedAt: nowIso,
              });
            }
          }

          tx.update(`staff/${targetUid}`, {
            name: updatedDoc.name,
            username: updatedDoc.username,
            allowedGoogleEmail: updatedDoc.allowedGoogleEmail,
            hasPassword: updatedDoc.hasPassword,
            roles: updatedDoc.roles,
            active: updatedDoc.active,
            updatedAt: updatedDoc.updatedAt,
          });

          const nextClassId = nextHomeroomClassName ? normalizeClassId(nextHomeroomClassName) : "";
          for (const existing of currentAssignments) {
            if (!nextClassId || existing.classId !== nextClassId) {
              tx.update(`classAssignments/${existing.id}`, {
                active: false,
                endDate: todayKey,
              });
            }
          }

          if (nextHomeroomClassName && nextClassId) {
            const matching = currentAssignments.find((item) => item.classId === nextClassId);
            if (!matching) {
              const assignmentId = makeAssignmentDocId(school.academicYear, targetUid, nextClassId);
              tx.set(`classAssignments/${assignmentId}`, {
                id: assignmentId,
                staffUid: targetUid,
                classId: nextClassId,
                className: nextHomeroomClassName,
                academicYear: school.academicYear,
                startDate: todayKey,
                endDate: null,
                active: true,
              });
            }
          }
        });
      } catch (error) {
        if (error instanceof FirestoreConflictError) {
          return context.json({ message: error.message }, 409);
        }
        throw error;
      }

      return context.json({
        staff: toStaffProfile(updatedDoc, nextHomeroomClassName),
      });
    },
  )
  .put("/assets/school/:filename", async (context) => {
    const storage = context.env.STORAGE;
    if (!storage) {
      return context.json({ message: "Penyimpanan Cloudflare R2 belum terikat." }, 503);
    }

    const filename = context.req.param("filename");
    let key: string;
    try {
      key = buildR2Key("schoolAssets", filename);
    } catch {
      return context.json({ message: "Nama berkas aset sekolah tidak valid." }, 400);
    }

    const contentTypeHeader = context.req.header("content-type")?.split(";")[0]?.trim() ?? "";
    if (!ALLOWED_SCHOOL_ASSET_TYPES.has(contentTypeHeader)) {
      return context.json({ message: "Format berkas harus PNG, JPEG, WebP, atau SVG." }, 400);
    }

    const bodyBuffer = await context.req.arrayBuffer();
    if (bodyBuffer.byteLength === 0) {
      return context.json({ message: "Berkas aset sekolah tidak boleh kosong." }, 400);
    }
    if (bodyBuffer.byteLength > MAX_SCHOOL_ASSET_BYTES) {
      return context.json({ message: "Ukuran berkas maksimal 2 MB." }, 413);
    }

    await storage.put(key, bodyBuffer, {
      httpMetadata: {
        contentType: contentTypeHeader,
        cacheControl: getCacheControlForPrefix("schoolAssets"),
      },
    });

    return context.json({
      key,
      filename,
      url: `/api/assets/school/${encodeURIComponent(filename)}`,
      contentType: contentTypeHeader,
      size: bodyBuffer.byteLength,
    });
  });
