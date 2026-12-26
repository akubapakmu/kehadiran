import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import {
  type ClassRecord,
  type ClassSummary,
  CreateClassInputSchema,
  makeClassDocId,
  UpdateClassInputSchema,
} from "../../shared/students.ts";
import { createWorkerFirestore, requireAuth, requireRole, type WorkerAppEnv } from "../lib/auth.ts";
import { FirestoreConflictError } from "../lib/firestore.ts";
import { loadSchoolSettings } from "../lib/school-data.ts";
import {
  buildClassSummaries,
  formatValidationMessage,
  loadClassesForAcademicYear,
  loadStudentsByClassId,
  loadStudentsForAcademicYear,
  normalizeClassName,
  renameOrUpdateClass,
} from "../lib/student-store.ts";

export const classesRoutes = new Hono<WorkerAppEnv>()
  .use("*", requireAuth)
  .get("/", async (context) => {
    const firestore = createWorkerFirestore(context.env);
    if (!firestore) {
      return context.json({ message: "Koneksi database Firestore belum terkonfigurasi." }, 503);
    }

    const settings = await loadSchoolSettings(firestore);
    const [classes, students] = await Promise.all([
      loadClassesForAcademicYear(firestore, settings.academicYear),
      loadStudentsForAcademicYear(firestore, settings.academicYear),
    ]);

    return context.json({
      classes: buildClassSummaries(classes, students),
      academicYear: settings.academicYear,
    });
  })
  .post(
    "/",
    requireRole("tu", "admin"),
    zValidator("json", CreateClassInputSchema, (result, context) => {
      if (!result.success) {
        return context.json({ message: formatValidationMessage(result.error.issues) }, 400);
      }
    }),
    async (context) => {
      const firestore = createWorkerFirestore(context.env);
      if (!firestore) {
        return context.json({ message: "Koneksi database Firestore belum terkonfigurasi." }, 503);
      }

      const settings = await loadSchoolSettings(firestore);
      const input = context.req.valid("json");
      const cleanName = normalizeClassName(input.name);
      const classId = makeClassDocId(settings.academicYear, cleanName);
      const nowIso = new Date().toISOString();

      const classDoc: ClassRecord = {
        id: classId,
        name: cleanName,
        academicYear: settings.academicYear,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      try {
        await firestore.runTransaction(async (tx) => {
          const existing = await tx.get<Partial<ClassRecord>>(`classes/${classId}`);
          if (existing.exists) {
            throw new FirestoreConflictError(
              `Kelas "${cleanName}" sudah terdaftar pada tahun ajaran ${settings.academicYear}.`,
            );
          }
          tx.create(`classes/${classId}`, classDoc as unknown as Record<string, unknown>);
        });
      } catch (error) {
        if (error instanceof FirestoreConflictError) {
          return context.json({ message: error.message }, 409);
        }
        throw error;
      }

      const existingStudents = await loadStudentsByClassId(firestore, classId);
      const classSummary: ClassSummary = {
        ...classDoc,
        studentCount: existingStudents.length,
        activeStudentCount: existingStudents.filter((student) => student.active).length,
      };

      return context.json({ class: classSummary }, 201);
    },
  )
  .patch(
    "/:id",
    requireRole("tu", "admin"),
    zValidator("json", UpdateClassInputSchema, (result, context) => {
      if (!result.success) {
        return context.json({ message: formatValidationMessage(result.error.issues) }, 400);
      }
    }),
    async (context) => {
      const firestore = createWorkerFirestore(context.env);
      if (!firestore) {
        return context.json({ message: "Koneksi database Firestore belum terkonfigurasi." }, 503);
      }

      const classId = context.req.param("id");
      const input = context.req.valid("json");
      const authStaff = context.get("authStaff");

      try {
        const outcome = await renameOrUpdateClass({
          firestore,
          classId,
          nextRawName: input.name,
          actorUid: authStaff.uid,
        });

        if (outcome.status === "not_found") {
          return context.json({ message: "Data kelas tidak ditemukan." }, 404);
        }

        return context.json({ class: outcome.classSummary });
      } catch (error) {
        if (error instanceof FirestoreConflictError) {
          return context.json({ message: error.message }, 409);
        }
        throw error;
      }
    },
  )
  .delete("/:id", requireRole("tu", "admin"), async (context) => {
    const firestore = createWorkerFirestore(context.env);
    if (!firestore) {
      return context.json({ message: "Koneksi database Firestore belum terkonfigurasi." }, 503);
    }

    const classId = context.req.param("id");
    const existingSnap = await firestore.getDocument<Partial<ClassRecord>>(`classes/${classId}`);
    if (!existingSnap.exists || !existingSnap.data) {
      return context.json({ message: "Data kelas tidak ditemukan." }, 404);
    }

    const studentsInClass = await loadStudentsByClassId(firestore, classId);
    if (studentsInClass.length > 0) {
      return context.json(
        {
          message: `Kelas "${existingSnap.data.name ?? classId}" tidak dapat dihapus karena masih memiliki ${studentsInClass.length} data siswa. Pindahkan atau hapus siswa terlebih dahulu.`,
        },
        409,
      );
    }

    await firestore.deleteDocument(`classes/${classId}`);
    return context.json({ ok: true as const, id: classId });
  });
