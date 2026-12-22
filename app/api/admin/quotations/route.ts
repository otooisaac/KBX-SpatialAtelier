
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ADMIN_EMAIL = (process.env.KBX_ADMIN_EMAIL || "").trim().toLowerCase();

function getAdminDatabase() {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("Supabase URL and service-role key must be configured.");
  }

  return createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

async function authorizeAdmin() {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !ADMIN_EMAIL) {
    return {
      ok: false as const,
      status: 500,
      error: "Admin authentication environment is not configured.",
    };
  }

  const cookieStore = cookies();

  const authClient = createServerClient(
    SUPABASE_URL,
    SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(values) {
          try {
            values.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Read-only server context.
          }
        },
      },
    }
  );

  const { data, error } = await authClient.auth.getUser();
  const email = data.user?.email?.trim().toLowerCase() || "";

  if (error || !data.user || !email || email !== ADMIN_EMAIL) {
    return {
      ok: false as const,
      status: 401,
      error: "You are not authorised to manage quotations.",
    };
  }

  return {
    ok: true as const,
    email,
    userId: data.user.id,
  };
}

function jsonError(error: unknown) {
  return error instanceof Error
    ? error.message
    : "Quotation request failed.";
}

function numberValue(value: unknown, fallback = 0) {
  const number = Number(value);

  return Number.isFinite(number) ? number : fallback;
}

function isObject(value: unknown): value is Record<string, any> {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value)
  );
}

function withCompatibilityFields(quotation: any, snapshot?: any) {
  return {
    ...quotation,
    current_version: quotation.current_revision_number,
    payload:
      snapshot ??
      quotation.quotation_snapshot ??
      null,
  };
}

function quotationFields(body: any, userId: string) {
  const payload = body.payload;

  return {
    client_name: String(body.clientName || "").trim(),
    client_phone: String(body.clientPhone || "").trim(),
    client_email: String(body.clientEmail || "").trim(),
    project_name: String(body.projectName || "").trim(),
    project_type: String(body.projectType || "").trim(),
    project_location: String(body.projectLocation || "").trim(),
    prepared_by: String(payload.preparedBy || "KBX Spatial Atelier").trim(),

    currency: "GHS",

    cost_subtotal: numberValue(
      payload.costSubtotal ?? payload.mainProjectCost
    ),
    markup_percent: numberValue(payload.markupPercent),
    markup_amount: numberValue(
      payload.markupAmount ?? payload.markup
    ),
    subtotal: numberValue(payload.subtotal),
    discount_amount: numberValue(
      payload.discountAmount ?? payload.discount
    ),
    labour_total: numberValue(
      payload.labourTotal ?? payload.labour
    ),
    transport_total: numberValue(
      payload.transportTotal ?? payload.transport
    ),
    other_expenses_total: numberValue(
      payload.otherExpensesTotal ?? payload.otherService
    ),
    grand_total: numberValue(body.grandTotal),

    notes:
      typeof payload.notes === "string"
        ? payload.notes
        : null,
    commencement:
      typeof payload.commencement === "string"
        ? payload.commencement
        : null,
    duration:
      typeof payload.duration === "string"
        ? payload.duration
        : null,
    issue_date:
      typeof payload.issueDate === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(payload.issueDate)
        ? payload.issueDate
        : null,

    updated_by: userId,
    updated_at: new Date().toISOString(),
  };
}

async function recordQuotationEvent(
  db: ReturnType<typeof getAdminDatabase>,
  values: {
    quotationId: string;
    revisionId: string;
    eventType: string;
    actorId: string;
    details: Record<string, unknown>;
  }
) {
  const { error } = await db
    .from("kbx_quotation_events")
    .insert({
      quotation_id: values.quotationId,
      revision_id: values.revisionId,
      event_type: values.eventType,
      actor_id: values.actorId,
      details: values.details,
    });

  if (error) {
    // The quotation and revision remain saved even if activity logging fails.
    console.error("Quotation event logging error:", error);
  }
}

// GET: List saved quotations or retrieve one with its latest snapshot.
export async function GET(request: NextRequest) {
  try {
    const auth = await authorizeAdmin();

    if (!auth.ok) {
      return NextResponse.json(
        { success: false, error: auth.error },
        { status: auth.status }
      );
    }

    const db = getAdminDatabase();
    const id = request.nextUrl.searchParams.get("id");

    if (id) {
      const { data: quotation, error } = await db
        .from("kbx_quotations")
        .select("*")
        .eq("id", id)
        .maybeSingle();

      if (error) throw new Error(error.message);

      if (!quotation) {
        return NextResponse.json(
          { success: false, error: "Quotation not found." },
          { status: 404 }
        );
      }

      const { data: revision, error: revisionError } = await db
        .from("kbx_quotation_revisions")
        .select("*")
        .eq("quotation_id", id)
        .eq(
          "revision_number",
          quotation.current_revision_number
        )
        .maybeSingle();

      if (revisionError) throw new Error(revisionError.message);

      if (!revision) {
        return NextResponse.json(
          {
            success: false,
            error: "No saved revision was found for this quotation.",
          },
          { status: 404 }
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
    }

    const { data, error } = await db
      .from("kbx_quotations")
      .select(
        "id, quotation_number, client_name, client_phone, client_email, project_name, project_type, project_location, grand_total, current_revision_number, status, updated_at"
      )
      .neq("status", "archived")
      .order("updated_at", { ascending: false });

    if (error) throw new Error(error.message);

    const quotations = (data || []).map((quotation) => ({
      ...quotation,
      current_version: quotation.current_revision_number,
    }));

    return NextResponse.json({
      success: true,
      quotations,
    });
  } catch (error) {
    console.error("Quotation GET error:", error);

    return NextResponse.json(
      { success: false, error: jsonError(error) },
      { status: 500 }
    );
  }
}

// POST: Create a quotation or save a new revision of an existing one.
export async function POST(request: NextRequest) {
  try {
    const auth = await authorizeAdmin();

    if (!auth.ok) {
      return NextResponse.json(
        { success: false, error: auth.error },
        { status: auth.status }
      );
    }

    const body = await request.json();

    const clientName = String(body.clientName || "").trim();
    const projectName = String(body.projectName || "").trim();
    const payload = body.payload;
    const grandTotal = numberValue(body.grandTotal, NaN);

    if (
      !clientName ||
      !projectName ||
      !isObject(payload)
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Client, project and complete estimator data are required.",
        },
        { status: 400 }
      );
    }

    if (!Number.isFinite(grandTotal) || grandTotal < 0) {
      return NextResponse.json(
        { success: false, error: "Quotation total is invalid." },
        { status: 400 }
      );
    }

    const db = getAdminDatabase();
    const id =
      typeof body.id === "string" && body.id.trim()
        ? body.id.trim()
        : null;

    const quotationNumber = String(
      body.quotationNumber || ""
    ).trim();

    const fields = quotationFields(body, auth.userId);

    let quotation: any;
    let revisionNumber = 1;
    let revision: any;

    if (id) {
      // Existing quotation: keep its ID and quotation number.
      const { data: existing, error: existingError } = await db
        .from("kbx_quotations")
        .select("*")
        .eq("id", id)
        .maybeSingle();

      if (existingError) throw new Error(existingError.message);

      if (!existing) {
        return NextResponse.json(
          {
            success: false,
            error: "The quotation being revised no longer exists.",
          },
          { status: 404 }
        );
      }

      if (existing.status === "archived") {
        return NextResponse.json(
          {
            success: false,
            error: "An archived quotation cannot be revised.",
          },
          { status: 400 }
        );
      }

      revisionNumber =
        Number(existing.current_revision_number || 0) + 1;

      const { data: newRevision, error: revisionError } = await db
        .from("kbx_quotation_revisions")
        .insert({
          quotation_id: id,
          revision_number: revisionNumber,
          quotation_snapshot: payload,
          issued_by: auth.userId,
        })
        .select("*")
        .single();

      if (revisionError) throw new Error(revisionError.message);

      revision = newRevision;

      const { data: updated, error: updateError } = await db
        .from("kbx_quotations")
        .update({
          ...fields,
          current_revision_number: revisionNumber,
        })
        .eq("id", id)
        .select("*")
        .single();

      if (updateError) {
        await db
          .from("kbx_quotation_revisions")
          .delete()
          .eq("id", revision.id);

        throw new Error(updateError.message);
      }

      quotation = updated;

      await recordQuotationEvent(db, {
        quotationId: id,
        revisionId: revision.id,
        eventType: "revision_created",
        actorId: auth.userId,
        details: {
          revision_number: revisionNumber,
          quotation_number: quotation.quotation_number,
          grand_total: grandTotal,
        },
      });
    } else {
      // New quotation: let Supabase generate the quotation number
      // if the estimator did not supply one.
      const insertFields: Record<string, any> = {
        ...fields,
        current_revision_number: 0,
        status: "draft",
        created_by: auth.userId,
      };

      if (quotationNumber) {
        insertFields.quotation_number = quotationNumber;
      }

      const { data: created, error: createError } = await db
        .from("kbx_quotations")
        .insert(insertFields)
        .select("*")
        .single();

      if (createError) throw new Error(createError.message);

      quotation = created;

      const { data: newRevision, error: revisionError } = await db
        .from("kbx_quotation_revisions")
        .insert({
          quotation_id: quotation.id,
          revision_number: 1,
          quotation_snapshot: payload,
          issued_by: auth.userId,
        })
        .select("*")
        .single();

      if (revisionError) {
        await db
          .from("kbx_quotations")
          .delete()
          .eq("id", quotation.id);

        throw new Error(revisionError.message);
      }

      revision = newRevision;
      revisionNumber = 1;

      const { data: updated, error: updateError } = await db
        .from("kbx_quotations")
        .update({
          current_revision_number: revisionNumber,
          updated_at: new Date().toISOString(),
        })
        .eq("id", quotation.id)
        .select("*")
        .single();

      if (updateError) throw new Error(updateError.message);

      quotation = updated;

      await recordQuotationEvent(db, {
        quotationId: quotation.id,
        revisionId: revision.id,
        eventType: "quotation_created",
        actorId: auth.userId,
        details: {
          revision_number: revisionNumber,
          quotation_number: quotation.quotation_number,
          grand_total: grandTotal,
        },
      });
    }

    return NextResponse.json({
      success: true,
      quotation: withCompatibilityFields(
        quotation,
        payload
      ),
      revision,
      message:
        revisionNumber === 1
          ? "Quotation saved successfully."
          : "Quotation revision saved successfully.",
    });
  } catch (error) {
    console.error("Quotation POST error:", error);

    return NextResponse.json(
      { success: false, error: jsonError(error) },
      { status: 500 }
    );
  }
}
