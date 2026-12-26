import { connectDB } from "./db";
import mongoose from "mongoose";
import { conflict, validationError } from "./errors";

// Propagate the transaction session to every model call, including audit records.
// Academic writes must fail closed on a standalone MongoDB deployment.
export async function academicWrite<T>(operation: () => Promise<T>) {
  await connectDB();
  mongoose.set("transactionAsyncLocalStorage", true);
  return mongoose.connection.transaction(operation);
}

export function localTimeAt(date: Date, zone: string) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: zone, hourCycle: "h23", hour: "2-digit", minute: "2-digit",
  }).format(date);
}

export function scheduledInstant(day: string, time: string, zone: string) {
  const wall = Date.parse(day + "T" + time + ":00Z");
  const formatter = new Intl.DateTimeFormat("sv-SE", {
    timeZone: zone, dateStyle: "short", timeStyle: "short", hourCycle: "h23",
  });
  let instant = wall;
  for (let i = 0; i < 3 && Number.isFinite(instant); i++) {
    const local = formatter.format(instant).replace(" ", "T");
    if (local === day + "T" + time) return new Date(instant);
    instant += wall - Date.parse(local + ":00Z");
  }
  throw validationError({ localTime: "Choose a valid local date and time." });
}

export function checkMarksWindow(test: { state: string; scheduledAt: Date; publishedAt?: Date | null }) {
  if (test.state === "published" || test.publishedAt) throw conflict("Published marks are locked.");
  if (!(test.scheduledAt?.getTime() <= Date.now())) throw conflict("Marks open at the scheduled start time.");
}
