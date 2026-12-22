
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { requireAdmin } from "../../../../lib/require-admin";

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

function isObject(value: unknown): value is Record<string, any> {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value)
  );
}

function numberValue(value: unknown, fallback = 0) {
  const number = Number(value);

  return Number.isFinite(number) ? number : fallback;
}

function withCompatibilityFields(quotation: any, snapshot?: any) {
  return {
    ...quotation,
    current_version: quotation.current_revision_number,
    payload: snapshot ?? null,
  };
}

type RouteContext = {
  params: {
    id: string;
  };
};

// GET: Retrieve a quotation and its latest complete revision.
export async function GET(
  _request: Request,
  { params }: RouteContext
) {
  const auth = await requireAdmin();

  if (!auth.authorized) return auth.response;

  try {
    const supabase = getSupabaseAdmin();

    const { data: quotation, error } = await supabase
      .from("kbx_quotations")
      .select("*")
      .eq("id", params.id)
      .maybeSingle();

    if (error) throw error;

    if (!quotation) {
      return errorResponse("Quotation not found.", 404);
    }

    const { data: revision, error: revisionError } = await supabase
      .from("kbx_quotation_revisions")
      .select("*")
      .eq("quotation_id", params.id)
      .eq(
        "revision_number",
        quotation.current_revision_number
      )
      .maybeSingle();

    if (revisionError) throw revisionError;

    if (!revision) {
      return errorResponse(
        "No saved revision was found for this quotation.",
        404
      );
    }

    return NextResponse.json({
      success: true,
      quotation: withCompatibilityFields(
        quotation,
        revision.quotation_snapshot
      ),
      revision,
    });
  } catch (error) {
    console.error("Quotation fetch error:", error);

    return errorResponse(
      "Unable to retrieve this quotation.",
      500
    );
  }
}

// PATCH: Update quotation information and optionally create a new revision.
export async function PATCH(
  request: Request,
  { params }: RouteContext
) {
  const auth = await requireAdmin();

  if (!auth.authorized) return auth.response;

  try {
    const body = await request.json();
    const supabase = getSupabaseAdmin();

    const { data: existing, error: existingError } = await supabase
      .from("kbx_quotations")
      .select("*")
      .eq("id", params.id)
      .maybeSingle();

    if (existingError) throw existingError;

    if (!existing) {
      return errorResponse("Quotation not found.", 404);
    }

    if (existing.status === "archived") {
      return errorResponse(
        "An archived quotation cannot be revised.",
        400
      );
    }

    const snapshot =
      body.quotation_data !== undefined
        ? body.quotation_data
        : body.payload;

    if (
      snapshot !== undefined &&
      !isObject(snapshot)
    ) {
      return errorResponse("Invalid quotation data.");
    }

    const updates: Record<string, unknown> = {};

    const fields = [
      "client_name",
      "client_phone",
      "client_email",
      "project_name",
      "project_type",
      "project_location",
      "prepared_by",
      "status",
      "notes",
      "commencement",
      "duration",
    ] as const;

    for (const field of fields) {
      if (body[field] !== undefined) {
        updates[field] =
          typeof body[field] === "string"
            ? body[field].trim()
            : body[field];
      }
    }

    if (body.grand_total !== undefined) {
      const total = numberValue(body.grand_total, NaN);

      if (!Number.isFinite(total) || total < 0) {
        return errorResponse("Quotation total is invalid.");
      }

      updates.grand_total = total;
    }

    let revision: any = null;
    let revisionNumber = Number(
      existing.current_revision_number || 0
    );

    if (snapshot !== undefined) {
      revisionNumber += 1;

      const { data: newRevision, error: revisionError } =
        await supabase
          .from("kbx_quotation_revisions")
          .insert({
            quotation_id: params.id,
            revision_number: revisionNumber,
            quotation_snapshot: snapshot,
          })
          .select("*")
          .single();

      if (revisionError) throw revisionError;

      revision = newRevision;
      updates.current_revision_number = revisionNumber;

      if (snapshot.issueDate) {
        updates.issue_date = snapshot.issueDate;
      }

      if (snapshot.notes !== undefined) {
        updates.notes = snapshot.notes;
      }

      if (snapshot.commencement !== undefined) {
        updates.commencement = snapshot.commencement;
      }

      if (snapshot.duration !== undefined) {
        updates.duration = snapshot.duration;
      }
    }

    if (Object.keys(updates).length === 0) {
      return errorResponse("No changes were provided.");
    }

    updates.updated_at = new Date().toISOString();

    const { data: quotation, error: updateError } = await supabase
      .from("kbx_quotations")
      .update(updates)
      .eq("id", params.id)
      .select("*")
      .single();

    if (updateError) {
      if (revision?.id) {
        await supabase
          .from("kbx_quotation_revisions")
          .delete()
          .eq("id", revision.id);
      }

      throw updateError;
    }

    const { error: eventError } = await supabase
      .from("kbx_quotation_events")
      .insert({
        quotation_id: params.id,
        revision_id: revision?.id || null,
        event_type:
          revision
            ? "revision_created"
            : "quotation_updated",
        details: {
          revision_number: revisionNumber,
          updated_fields: Object.keys(updates),
        },
      });

    if (eventError) {
      console.error("Quotation event logging error:", eventError);
    }

    return NextResponse.json({
      success: true,
      quotation: withCompatibilityFields(
        quotation,
        snapshot
      ),
      revision,
      message: revision
        ? "Quotation revision saved successfully."
        : "Quotation updated successfully.",
    });
  } catch (error) {
    console.error("Quotation update error:", error);

    return errorResponse(
      "Unable to update quotation.",
      500
    );
  }
}

// DELETE: Archive a quotation instead of permanently deleting it.
export async function DELETE(
  _request: Request,
  { params }: RouteContext
) {
  const auth = await requireAdmin();

  if (!auth.authorized) return auth.response;

  try {
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase
      .from("kbx_quotations")
      .update({
        status: "archived",
        updated_at: new Date().toISOString(),
      })
      .eq("id", params.id)
      .select("*")
      .maybeSingle();

    if (error) throw error;

    if (!data) {
      return errorResponse("Quotation not found.", 404);
    }

    const { error: eventError } = await supabase
      .from("kbx_quotation_events")
      .insert({
        quotation_id: params.id,
        event_type: "quotation_archived",
        details: {
          quotation_number: data.quotation_number,
        },
      });

    if (eventError) {
      console.error("Quotation archive event error:", eventError);
    }

    return NextResponse.json({
      success: true,
      quotation: withCompatibilityFields(data),
      message: "Quotation archived successfully.",
    });
  } catch (error) {
    console.error("Quotation archive error:", error);

    return errorResponse(
      "Unable to archive quotation.",
      500
    );
  }
}
