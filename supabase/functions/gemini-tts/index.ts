import { GoogleGenAI } from "npm:@google/genai@2.24.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return jsonResponse({ error: "Method not allowed." }, 405);

  const authorization = request.headers.get("Authorization");
  const apiKey = request.headers.get("apikey");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const geminiApiKey = Deno.env.get("GEMINI_API_KEY");
  if (!authorization || !apiKey || !supabaseUrl) {
    return jsonResponse({ error: "A signed-in Supabase session is required." }, 401);
  }
  if (!geminiApiKey) return jsonResponse({ error: "Gemini TTS is not configured on the server." }, 503);

  const authResponse = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: { Authorization: authorization, apikey: apiKey },
  });
  if (!authResponse.ok) return jsonResponse({ error: "Your session is invalid or expired." }, 401);

  let text: unknown;
  try {
    ({ text } = await request.json());
  } catch {
    return jsonResponse({ error: "Request body must be valid JSON." }, 400);
  }
  if (typeof text !== "string" || !text.trim() || text.length > 1200) {
    return jsonResponse({ error: "Question text must contain 1 to 1200 characters." }, 400);
  }

  try {
    const ai = new GoogleGenAI({ apiKey: geminiApiKey });
    const interaction = await ai.interactions.create({
      model: "gemini-3.8-flash-tts",
      input: [{
        type: "user_input",
        content: [{
          type: "text",
          text: text.trim(),
          annotations: [{
            type: "speech_metadata",
            style: "clear, natural English, conversational interview question",
          }],
        }],
      }],
      response_format: { type: "audio" },
      generation_config: { speech_config: [{ voice: "Kore" }] },
      store: false,
    });

    const outputAudio = interaction.output_audio;
    if (!outputAudio?.data) return jsonResponse({ error: "Gemini returned no audio." }, 502);
    return jsonResponse({
      audioBase64: outputAudio.data,
      mimeType: outputAudio.mime_type || "audio/wav",
    });
  } catch (error) {
    console.error("Gemini TTS request failed:", error);
    return jsonResponse({ error: "Gemini could not generate speech for this question." }, 502);
  }
});