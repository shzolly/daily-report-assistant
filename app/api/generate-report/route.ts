import { GoogleGenAI, ThinkingLevel } from "@google/genai"

const client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" })

export async function POST(req: Request) {
  const { activities, optionalActivities } = await req.json()

  const activitiesText = activities
    .map((act: any) => {
      const description = act.description?.trim()
      const note = act.note?.trim()
      return `${act.activity}${description ? `: ${description}` : ""}${note ? ` (Today's details: ${note})` : ""}`
    })
    .join("; ")
  const optionalText = optionalActivities?.trim() ? `Additional activities: ${optionalActivities.trim()}` : ""

  const prompt = `You are a helpful assistant that writes professional daily reports for software developers. 
Based on the following activities, create a concise single-paragraph daily report (no bullet points, no lists) that a manager can quickly read and understand.

Selected activity details: ${activitiesText || "None"}
${optionalText}

Write as ONE CONTINUOUS PARAGRAPH - no date, no line breaks, no bullet points, no dashes. Do not mention hours, duration, or total time. Include all activities, work in any of today's details, and be professional and concise. Start directly with the content.`

  try {
    const response = await client.models.generateContent({
      model: "gemini-3.8-flash",
      contents: [{ parts: [{ text: prompt }] }],
      config: {
        // Thinking uses up output tokens too, so leave room for the report itself.
        maxOutputTokens: 4096,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    })

    const text = response.text?.trim()
    if (!text) {
      throw new Error("Gemini returned an empty report")
    }
    return Response.json({ report: text })
  } catch (error) {
    console.error("Error generating report:", error)
    return Response.json({ error: "Failed to generate report" }, { status: 500 })
  }
}
