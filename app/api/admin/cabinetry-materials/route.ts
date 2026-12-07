
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { requireAdmin } from "../../../lib/require-admin";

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

function errorResponse(message: string, status = 400) {
  return NextResponse.json(
    { success: false, error: message },
    { status }
  );
}

function cleanString(value: unknown): string | null {
  if (typeof value !== "string") return null;

  const cleaned = value.trim();
  return cleaned || null;
}

function validPrice(value: unknown): number | null {
  const price = Number(value);

  if (!Number.isFinite(price) || price < 0) {
    return null;
  }

  return price;
}

const allowedFields = [
  "material_name",
  "category",
  "item_type",
  "thickness",
  "dimensions",
  "colour",
  "unit",
  "description",
  "image_path",
  "unit_price",
  "is_active",
] as const;

// GET: Retrieve catalogue items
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

    return errorResponse(
      "Unable to retrieve catalogue items.",
      500
    );
  }
}

// POST: Add a new catalogue item
export async function POST(request: Request) {
  const auth = await requireAdmin();

  if (!auth.authorized) {
    return auth.response;
  }

  try {
    const body = await request.json();

    const materialName = cleanString(body.material_name);
    const category = cleanString(body.category);
    const unit = cleanString(body.unit);

    if (!materialName || !category || !unit) {
      return errorResponse(
        "Item name, category and unit are required."
      );
    }

    const unitPrice = validPrice(body.unit_price ?? 0);

    if (unitPrice === null) {
      return errorResponse("Enter a valid unit price.");
    }

    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase
      .from("cabinetry_materials")
      .insert({
        material_name: materialName,
        category,
        item_type: cleanString(body.item_type) || "material",
        thickness: cleanString(body.thickness),
        dimensions: cleanString(body.dimensions),
        colour: cleanString(body.colour),
        unit,
        description: cleanString(body.description),
        image_path: cleanString(body.image_path),
        unit_price: unitPrice,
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
    console.error("Material creation error:", error);

    return errorResponse(
      "Unable to create catalogue item.",
      500
    );
  }
}

// PATCH: Update an existing catalogue item
export async function PATCH(request: Request) {
  const auth = await requireAdmin();

  if (!auth.authorized) {
    return auth.response;
  }

  try {
    const body = await request.json();
    const id = cleanString(body.id);

    if (!id) {
      return errorResponse("Catalogue item ID is required.");
    }

    const updates: Record<string, unknown> = {};

    for (const field of allowedFields) {
      if (body[field] === undefined) continue;

      if (field === "unit_price") {
        const price = validPrice(body.unit_price);

        if (price === null) {
          return errorResponse("Enter a valid unit price.");
        }

        updates.unit_price = price;
      } else if (field === "is_active") {
        if (typeof body.is_active !== "boolean") {
          return errorResponse("Invalid active status.");
        }

        updates.is_active = body.is_active;
      } else {
        updates[field] = cleanString(body[field]);
      }
    }

    if (Object.keys(updates).length === 0) {
      return errorResponse("No valid changes were provided.");
    }

    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase
      .from("cabinetry_materials")
      .update(updates)
      .eq("id", id)
      .select()
      .single();

    if (error) throw error;

    return NextResponse.json({
      success: true,
      material: data,
    });
  } catch (error) {
    console.error("Material update error:", error);

    return errorResponse(
      "Unable to update catalogue item.",
      500
    );
  }
}

// DELETE: Deactivate an item instead of permanently deleting it
export async function DELETE(request: Request) {
  const auth = await requireAdmin();

  if (!auth.authorized) {
    return auth.response;
  }

  try {
    const body = await request.json();
    const id = cleanString(body.id);

    if (!id) {
      return errorResponse("Catalogue item ID is required.");
    }

    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase
      .from("cabinetry_materials")
      .update({ is_active: false })
      .eq("id", id)
      .select()
      .single();

    if (error) throw error;

    return NextResponse.json({
      success: true,
      material: data,
      message: "Catalogue item deactivated successfully.",
    });
  } catch (error) {
    console.error("Material deactivation error:", error);

    return errorResponse(
      "Unable to deactivate catalogue item.",
      500
    );
  }
}
