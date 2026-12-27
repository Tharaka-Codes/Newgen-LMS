import { z } from "zod";
import { connectDB, toObjectId } from "@/core/db";
import { requireCenterScope } from "@/core/auth";
import { jsonError, jsonOk, parseJsonBody } from "@/core/http";
import { createRequestId, forbidden, notFound, validationError } from "@/core/errors";
import { objectIdSchema, studySchema, studyGoalSchema } from "@/core/schemas";
import { toLocalDateKey } from "@/lib/format";
import { StudySession, StudyGoal } from "@/modules/learning/study";

const identifier = z.object({ id: objectIdSchema }).strict();

async function handle(request: Request) {
  const requestId = createRequestId();
  try {
    const summary = request.method === "GET" && new URL(request.url).searchParams.get("summary") === "today";
    const ctx = await requireCenterScope(!summary);
    if (ctx.activeRole !== "student" || !ctx.studentProfileId) throw forbidden();
    const scope = {
      organizationId: ctx.organizationObjectId,
      centerId: ctx.centerObjectId,
      studentId: toObjectId(ctx.studentProfileId),
    };
    const today = toLocalDateKey(new Date(), ctx.centerTimezone);
    await connectDB();
    if (request.method === "GET") {
      if (summary) {
        const [sessions, goal] = await Promise.all([
          StudySession.find({ ...scope, day: today }).select("minutes -_id").lean(),
          StudyGoal.findOne(scope).select("minutes").lean(),
        ]);
        return jsonOk({ minutes: sessions.reduce((total, s) => total + s.minutes, 0), goal: goal?.minutes ?? null }, 200, requestId);
      }
      const [entries, goal] = await Promise.all([
        StudySession.find(scope).select("day course minutes note").sort({ day: -1, _id: -1 }).lean(),
        StudyGoal.findOne(scope).select("minutes").lean(),
      ]);
      return jsonOk({ entries, today, goal: goal?.minutes ?? null }, 200, requestId);
    }
    if (request.method === "PUT") {
      const input = await parseJsonBody(request, studyGoalSchema);
      const goal = input.hours * 60 + input.minutes;
      await StudyGoal.updateOne(scope, { $set: { minutes: goal } }, { upsert: true });
      return jsonOk({ goal }, 200, requestId);
    }
    if (request.method === "DELETE") {
      const { id } = await parseJsonBody(request, identifier);
      const result = await StudySession.deleteOne({ ...scope, _id: toObjectId(id) });
      if (!result.deletedCount) throw notFound();
    } else {
      const { id, ...data } = request.method === "PATCH"
        ? await parseJsonBody(request, studySchema.extend(identifier.shape))
        : { ...await parseJsonBody(request, studySchema), id: undefined };
      if (data.day > today) throw validationError({ day: "Choose today or earlier." }, "Choose today or earlier.");
      if (id) {
        const result = await StudySession.updateOne({ ...scope, _id: toObjectId(id) }, { $set: data });
        if (!result.matchedCount) throw notFound();
      } else {
        await StudySession.create({ ...scope, ...data });
      }
    }
    return jsonOk({ success: true }, 200, requestId);
  } catch (error) {
    return jsonError(error, requestId);
  }
}

export { handle as GET, handle as PUT, handle as POST, handle as PATCH, handle as DELETE };
