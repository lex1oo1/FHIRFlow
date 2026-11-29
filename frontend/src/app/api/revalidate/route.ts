import { timingSafeEqual } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";

function secretsMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function POST(request: NextRequest) {
  try {
    const expectedSecret = process.env.REVALIDATION_SECRET;
    if (!expectedSecret) {
      return NextResponse.json(
        { message: "Revalidation endpoint is not configured" },
        { status: 503 }
      );
    }

    const body = await request.json();
    const { path, tag, secret } = body ?? {};

    if (typeof secret !== "string" || !secretsMatch(secret, expectedSecret)) {
      return NextResponse.json({ message: "Invalid secret" }, { status: 401 });
    }

    if (typeof tag === "string" && tag.trim().length > 0) {
      revalidateTag(tag.trim());
      return NextResponse.json({ revalidated: true, tag: tag.trim(), now: Date.now() });
    }

    if (typeof path === "string" && path.startsWith("/")) {
      revalidatePath(path);
      return NextResponse.json({ revalidated: true, path, now: Date.now() });
    }

    return NextResponse.json(
      { message: "Must provide either a valid 'path' or 'tag' to revalidate" },
      { status: 400 }
    );
  } catch {
    return NextResponse.json(
      { message: "Invalid revalidation request" },
      { status: 400 }
    );
  }
}
