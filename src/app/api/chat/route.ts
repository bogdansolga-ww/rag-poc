import { openai } from "@ai-sdk/openai";
import { streamText } from "ai";
import { retrieveContext } from "@/lib/ai/retrieval";

export async function POST(request: Request) {
  const { messages, projectIds } = await request.json();

  // Get the latest user message for retrieval
  const lastUserMessage = messages.findLast(
    (m: { role: string }) => m.role === "user",
  );

  if (!lastUserMessage) {
    return new Response("No user message found", { status: 400 });
  }

  // Retrieve relevant code context
  const { context, sources } = await retrieveContext(
    lastUserMessage.content,
    projectIds ?? [],
  );

  const systemPrompt = `You are a code assistant with access to the following source files.
Answer questions based on the code provided. Reference specific files when relevant.
If the answer isn't in the provided context, say so.

${context}`;

  const result = streamText({
    model: openai(process.env.USED_LLM || "gpt-4.1"),
    system: systemPrompt,
    messages,
  });

  return result.toUIMessageStreamResponse({
    headers: {
      "X-Sources": JSON.stringify(sources),
    },
  });
}
