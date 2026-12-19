import { connection } from "next/server";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

export const instant = false;

export default async function Page() {
  await connection();
  const session = await auth();
  redirect(session?.user ? "/dashboard/home" : "/login");
}
