import { openai } from "@ai-sdk/openai";
import { streamText } from "ai";
import { retrieveContext } from "@/lib/ai/retrieval";

export async function POST(request: Request) {
  const { messages, projectIds } = await request.json();

  console.log("[chat] Messages received:", JSON.stringify(messages, null, 2));
  console.log("[chat] ProjectIds:", projectIds);

  // Get the latest user message for retrieval
  const lastUserMessage = messages.findLast(
    (m: { role: string }) => m.role === "user",
  );

  console.log("[chat] Last user message:", JSON.stringify(lastUserMessage, null, 2));

  if (!lastUserMessage) {
    return new Response("No user message found", { status: 400 });
  }

  // Extract text from message parts (AI SDK message format)
  const userQuery = lastUserMessage.parts?.[0]?.text || lastUserMessage.content || "";

  console.log("[chat] Extracted query:", userQuery);

  if (!userQuery) {
    return new Response("Empty user message", { status: 400 });
  }

  // Retrieve relevant code context
  const { context, sources } = await retrieveContext(
    userQuery,
    projectIds ?? [],
  );

  const systemPrompt = `You are a code assistant with access to the following source files.
Answer questions based on the code provided. Reference specific files when relevant.
If the answer isn't in the provided context, say so.

${context}`;

  // Transform messages to the format expected by streamText
  const transformedMessages = messages.map((msg: any) => ({
    role: msg.role,
    content: msg.parts?.[0]?.text || msg.content || "",
  }));

  console.log("[chat] Transformed messages:", JSON.stringify(transformedMessages, null, 2));

  const result = streamText({
    model: openai(process.env.USED_LLM || "gpt-4.1"),
    system: systemPrompt,
    messages: transformedMessages,
  });

  return result.toUIMessageStreamResponse({
    headers: {
      "X-Sources": JSON.stringify(sources),
    },
  });
}
