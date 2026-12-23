import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { buildLogicalFilename } from "@/lib/dropbox/upload";
import { readFirstPage } from "@/lib/ai/suggest-filename";

export const runtime = "nodejs";
export const maxDuration = 45;

const MAX_BYTES = 4_000_000;

/**
 * POST /api/upload/suggest-name — body: page 1 as a (shrunk) JPEG.
 * Returns { name } in the same date_sender form as filed documents, without
 * extension, or { name: null } when nothing useful could be read.
 */
export async function POST(request: Request) {
  console.log("[api/upload/suggest-name] start");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const buf = Buffer.from(await request.arrayBuffer());
  const isJpeg = buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  if (!isJpeg || buf.length > MAX_BYTES)
    return NextResponse.json({ error: "Send page 1 as a JPEG under 4 MB" }, { status: 400 });

  try {
    const page = await readFirstPage(buf);
    const name =
      page.sender || page.title
        ? buildLogicalFilename({
            documentDateISO: page.document_date,
            sender: page.sender,
            title: page.title,
            originalFilename: "document.pdf",
          }).replace(/\.pdf$/, "")
        : null;
    console.log("[api/upload/suggest-name] end", name ? "suggested" : "nothing readable");
    return NextResponse.json({ name });
  } catch (e) {
    console.warn("[api/upload/suggest-name] failed", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "No suggestion" }, { status: 502 });
  }
}
