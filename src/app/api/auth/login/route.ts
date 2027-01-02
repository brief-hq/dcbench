import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { loginSchema } from "@/lib/validators/user";
import { jsonResponse } from "@/lib/api/response";

export async function POST(req: NextRequest) {
  const body = await req.json();
  const parsed = loginSchema.safeParse(body);

  if (!parsed.success) {
    return Response.json({ error: "Something went wrong" }, { status: 400 });
  }

  const { email } = parsed.data;

  const user = await db.query.users.findFirst({
    where: eq(users.email, email),
  });

  if (!user) {
    return Response.json({ error: "Something went wrong" }, { status: 401 });
  }

  // In production, verify password hash here.
  // For local development, we accept any password for seeded users.

  const sessionToken = `prism_${user.id}`;

  const response = jsonResponse({
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    },
  });

  // Set session cookie
  response.headers.set(
    "Set-Cookie",
    `prism_session=${sessionToken}; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400`
  );

  return response;
}
