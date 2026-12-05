
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { requireAdmin } from "@/lib/require-admin";

export const runtime = "nodejs";

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new Error("Supabase configuration is missing.");
  }

  return createClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

export async function POST(request: Request) {
  const auth = await requireAdmin();

  if (!auth.authorized) {
    return auth.response;
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { success: false, error: "No image file was provided." },
        { status: 400 }
      );
    }

    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp",
    ];

    if (!allowedTypes.includes(file.type)) {
      return NextResponse.json(
        { success: false, error: "Use JPG, PNG or WEBP images." },
        { status: 400 }
      );
    }

    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json(
        { success: false, error: "Image must not exceed 5MB." },
        { status: 400 }
      );
    }

    const extension = file.type === "image/jpeg"
      ? "jpg"
      : file.type.split("/")[1];

    const filePath = `${crypto.randomUUID()}.${extension}`;

    const supabase = getSupabaseAdmin();

    const { error } = await supabase.storage
      .from("cabinetry-materials")
      .upload(filePath, file, {
        contentType: file.type,
        upsert: false,
      });

    if (error) throw error;

    return NextResponse.json({
      success: true,
      image_path: filePath,
    });
  } catch (error) {
    console.error("Material image upload error:", error);

    return NextResponse.json(
      { success: false, error: "Image upload failed." },
      { status: 500 }
    );
  }
}
