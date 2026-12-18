import { createClient } from "@supabase/supabase-js";
import { authedUser, unauthorized } from "../../../lib/usage";

// The caller is identified from their Supabase access token (Authorization
// header), never from the request body. The service-role key is still used so
// RLS on sequence_steps can't get in the way, so every write below is scoped to
// the authenticated user's id.
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

export async function POST(request) {
  try {
    const caller = await authedUser(request);
    if (!caller) return unauthorized();
    const userId = caller.user.id;

    const { name, steps, sequenceId } = await request.json();

    if (!name?.trim() || !steps?.length) {
      return Response.json({ error: "Missing required fields" }, { status: 400 });
    }

    let seqId = sequenceId;

    if (!seqId) {
      // Create new sequence
      const { data, error } = await supabase
        .from("sequences")
        .insert({ name: name.trim(), user_id: userId })
        .select()
        .single();
      if (error) throw new Error("Failed to create sequence: " + error.message);
      seqId = data.id;
    } else {
      // Update existing — only if it belongs to the caller. Checking the
      // returned row (not just the filter) stops us from going on to delete
      // another user's steps when the update matched nothing.
      const { data: updated, error } = await supabase
        .from("sequences")
        .update({ name: name.trim() })
        .eq("id", seqId)
        .eq("user_id", userId)
        .select("id")
        .maybeSingle();
      if (error) throw new Error("Failed to update sequence: " + error.message);
      if (!updated) return Response.json({ error: "Sequence not found" }, { status: 404 });

      // Delete old steps
      const { error: delError } = await supabase
        .from("sequence_steps")
        .delete()
        .eq("sequence_id", seqId);
      if (delError) throw new Error("Failed to delete steps: " + delError.message);
    }

    // Insert steps
    for (const st of steps) {
      const { error } = await supabase.from("sequence_steps").insert({
        sequence_id: seqId,
        step_number: st.stepNumber,
        template_id: st.templateId || null,
        delay_days: st.delayDays || 0,
        subject: st.subject || "",
        body: st.body,
        user_id: userId,
      });
      if (error) throw new Error(`Step ${st.stepNumber} failed: ${error.message}`);
    }

    return Response.json({ success: true, sequenceId: seqId });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}
