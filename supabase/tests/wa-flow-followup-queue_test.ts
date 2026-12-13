import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

const originalFetch = globalThis.fetch;
const savedUrl = Deno.env.get("SUPABASE_URL");
const savedKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
Deno.env.set("SUPABASE_URL", "https://followup-queue-test.invalid");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "followup-queue-test-key");

const { collectCandidates } = await import("../functions/wa-flow-runner/index.ts");

const respond = (value: unknown) => new Response(JSON.stringify(value), {
  status: 200,
  headers: { "Content-Type": "application/json" },
});
const timestamp = () => new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString();
const refOf = (row: any) => `${row.id}:${row.last_message_at}`;
const cfg = { trigger_type: "no_reply_hours", no_reply_hours: 24 };

let conversations: any[] = [];
let triggeredRefs = new Set<string>();
let conversationReads = 0;

function reset(total = 1201) {
  const lastMessageAt = timestamp();
  conversations = Array.from({ length: total }, (_, index) => ({
    id: `conv-${String(total - index).padStart(4, "0")}`,
    contact_phone: `55119999${String(index).padStart(4, "0")}`,
    contact_name: `Contato ${index + 1}`,
    last_message_at: lastMessageAt,
    last_message_direction: "outbound",
  }));
  triggeredRefs = new Set();
  conversationReads = 0;

  globalThis.fetch = async (input) => {
    const url = new URL(input instanceof Request ? input.url : String(input));

    if (url.pathname.endsWith("/chat_conversations")) {
      conversationReads++;
      const cursor = url.searchParams.get("or")?.match(/id\.lt\.(conv-\d+)/)?.[1];
      const limit = Number(url.searchParams.get("limit") || 500);
      const remaining = cursor ? conversations.filter((row) => row.id < cursor) : conversations;
      return respond(remaining.slice(0, limit));
    }

    if (url.pathname.endsWith("/wa_flow_executions")) {
      const filter = url.searchParams.get("trigger_data->>trigger_ref") || "";
      const refs = filter.startsWith("in.(") ? filter.slice(4, -1).split(",") : [];
      return respond(refs.filter((ref) => triggeredRefs.has(ref)).map((ref) => ({ trigger_data: { trigger_ref: ref } })));
    }

    throw new Error(`Consulta inesperada: ${url.pathname}${url.search}`);
  };
}

Deno.test("follow-up passa dos 500 e a rodada seguinte continua pelos próximos 100", async () => {
  reset();
  triggeredRefs = new Set(conversations.slice(0, 500).map(refOf));

  const first = await collectCandidates(cfg, "owner", "flow");
  assertEquals(first.length, 100);
  assertEquals(first[0].data?.conversation_id, conversations[500].id);
  assertEquals(first[99].data?.conversation_id, conversations[599].id);
  assertEquals(conversationReads, 2);

  for (const candidate of first) triggeredRefs.add(String(candidate.refId));
  const second = await collectCandidates(cfg, "owner", "flow");
  assertEquals(second.length, 100);
  assertEquals(second[0].data?.conversation_id, conversations[600].id);
  assertEquals(second[99].data?.conversation_id, conversations[699].id);
});

Deno.test("contatos fora do público não travam as páginas seguintes da fila", async () => {
  reset();
  triggeredRefs = new Set(conversations.slice(0, 500).map(refOf));
  const rejectSecondPage = async (candidate: any) => {
    const id = String(candidate.data?.conversation_id || "");
    return conversations.slice(1000).some((row) => row.id === id);
  };

  const result = await collectCandidates(cfg, "owner", "flow", rejectSecondPage);
  assertEquals(result.length, 100);
  assertEquals(result[0].data?.conversation_id, conversations[1000].id);
  assertEquals(result[99].data?.conversation_id, conversations[1099].id);
  assertEquals(conversationReads, 3);
});

Deno.test("restore follow-up queue test environment", () => {
  globalThis.fetch = originalFetch;
  if (savedUrl) Deno.env.set("SUPABASE_URL", savedUrl); else Deno.env.delete("SUPABASE_URL");
  if (savedKey) Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", savedKey); else Deno.env.delete("SUPABASE_SERVICE_ROLE_KEY");
});
