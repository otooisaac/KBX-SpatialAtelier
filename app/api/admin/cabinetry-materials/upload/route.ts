
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { requireAdmin } from "../../../../lib/require-admin";

export const runtime = "nodejs";

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new Error("Supabase server configuration is missing.");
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
        {
          success: false,
          error: "Please select an image to upload.",
        },
        { status: 400 }
      );
    }

    const allowedTypes: Record<string, string> = {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
    };

    const extension = allowedTypes[file.type];

    if (!extension) {
      return NextResponse.json(
        {
          success: false,
          error: "Only JPG, PNG and WEBP images are allowed.",
        },
        { status: 400 }
      );
    }

    const maxSize = 5 * 1024 * 1024;

    if (file.size === 0) {
      return NextResponse.json(
        {
          success: false,
          error: "The selected image is empty.",
        },
        { status: 400 }
      );
    }

    if (file.size > maxSize) {
      return NextResponse.json(
        {
          success: false,
          error: "Image size must not exceed 5MB.",
        },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();

    const safeFileName =
      file.name
        .replace(/\.[^/.]+$/, "")
        .toLowerCase()
        .replace(/[^a-z0-9-]/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 60) || "catalogue-image";

    const imagePath = `catalogue/${crypto.randomUUID()}-${safeFileName}.${extension}`;

    const fileBuffer = Buffer.from(await file.arrayBuffer());

    const { data, error } = await supabase.storage
      .from("cabinetry-materials")
      .upload(imagePath, fileBuffer, {
        contentType: file.type,
        cacheControl: "3600",
        upsert: false,
      });

    if (error) {
      console.error("Storage upload error:", error);

      return NextResponse.json(
        {
          success: false,
          error: "Unable to upload image to storage.",
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      image_path: data.path,
      message: "Image uploaded successfully.",
    });
  } catch (error) {
    console.error("Catalogue image upload error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "An unexpected error occurred while uploading the image.",
      },
      { status: 500 }
    );
  }
}
