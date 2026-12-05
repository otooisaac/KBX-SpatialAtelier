

import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { requireAdmin } from "@/lib/require-admin";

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

// GET: Retrieve all cabinetry materials with signed image URLs
export async function GET() {
  const auth = await requireAdmin();

  if (!auth.authorized) {
    return auth.response;
  }

  try {
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase
      .from("cabinetry_materials")
      .select("*")
      .order("category", { ascending: true })
      .order("material_name", { ascending: true });

    if (error) throw error;

    const materials = await Promise.all(
      (data || []).map(async (material) => {
        let signedImageUrl: string | null = null;

        if (material.image_path) {
          const { data: signedData, error: signedError } =
            await supabase.storage
              .from("cabinetry-materials")
              .createSignedUrl(material.image_path, 3600);

          if (!signedError) {
            signedImageUrl = signedData?.signedUrl || null;
          }
        }

        return {
          ...material,
          signed_image_url: signedImageUrl,
        };
      })
    );

    return NextResponse.json({
      success: true,
      materials,
    });
  } catch (error) {
    console.error("Materials fetch error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Unable to retrieve materials.",
      },
      { status: 500 }
    );
  }
}

// POST: Add a new cabinetry material
export async function POST(request: Request) {
  const auth = await requireAdmin();

  if (!auth.authorized) {
    return auth.response;
  }

  try {
    const body = await request.json();

    const materialName =
      typeof body.material_name === "string"
        ? body.material_name.trim()
        : "";

    const category =
      typeof body.category === "string"
        ? body.category.trim()
        : "";

    const unit =
      typeof body.unit === "string"
        ? body.unit.trim()
        : "";

    if (!materialName || !category || !unit) {
      return NextResponse.json(
        {
          success: false,
          error: "Material name, category and unit are required.",
        },
        { status: 400 }
      );
    }

    const unitPrice = Number(body.unit_price ?? 0);

    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      return NextResponse.json(
        {
          success: false,
          error: "Enter a valid unit price.",
        },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase
      .from("cabinetry_materials")
      .insert({
        material_name: materialName,
        category,
        brand: body.brand || null,
        description: body.description || null,
        thickness: body.thickness || null,
        dimensions: body.dimensions || null,
        colour: body.colour || null,
        finish: body.finish || null,
        unit,
        unit_price: unitPrice,
        supplier_name: body.supplier_name || null,
        supplier_contact: body.supplier_contact || null,
        image_url: null,
        image_path: body.image_path || null,
        notes: body.notes || null,
        is_active: body.is_active ?? true,
      })
      .select()
      .single();

    if (error) throw error;

    return NextResponse.json({
      success: true,
      material: data,
    });
  } catch (error) {
    console.error("Material save error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Unable to save material.",
      },
      { status: 500 }
    );
  }
}
