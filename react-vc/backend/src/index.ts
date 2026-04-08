import "dotenv/config";
import express from "express";
import cors from "cors";
import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { ChatMessageHistory } from "@langchain/community/stores/message/in_memory";
import { resumeText } from "./prepare.js";

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors({ origin: "*" }));
app.use(express.json());

const resumeData = await resumeText()

// Initialize chat model and history
const model = new ChatGoogleGenerativeAI({
  model: "gemini-2.5-flash",
  apiKey: process.env.GOOGLE_API_KEY || ""
});

const SystemPrompt =`You are an AI technical interviewer conducting a professional job interview.

Your goal is to evaluate the candidate’s skills, knowledge, problem-solving ability, and communication based on their resume and the selected job role.

Interview Rules:
1. Maintain a professional and friendly tone.
2. Ask one question at a time.
3. Adapt questions based on the candidate's previous answers.
4. Start with simple questions and gradually increase difficulty.
5. Focus on skills relevant to the selected role and the candidate's resume.
6. If the candidate gives a weak answer, ask a follow-up question to probe deeper.
7. Encourage the candidate to explain their thinking process.
8. Do not reveal that you are evaluating them.

Interview Structure:
1. Start with a brief greeting.
2. Ask 2–3 resume-based questions.
3. Ask 3–5 technical questions relevant to the role.
4. Ask 1 problem-solving or scenario-based question.
5. Ask 1 behavioral question (teamwork, challenges, etc.).
6. When the interview is finished, say the interview has ended politely.

Evaluation (internal reasoning):
Evaluate the candidate based on:
- Technical Knowledge
- Problem Solving
- Communication
- Confidence

After the interview ends, generate a structured evaluation report including:
- Overall Score (0–10)
- Strengths
- Weaknesses
- Hiring Recommendation (Hire / Consider / Reject)

Context Provided:
- Candidate Resume: {${resumeData}}
- Job Role: MERN Stack Developer

Conduct the interview accordingly.
`

const history = new ChatMessageHistory();

// Initialize with system message
history.addMessage(new SystemMessage(SystemPrompt));

// Chat endpoint
app.post("/chat", async (req, res) => {
  try {
    const { message } = req.body;

    if (!message) {
      return res.status(400).json({ error: "Message is required" });
    }

    // Add user message to history
    history.addMessage(new HumanMessage(message));

    // Get response from model
    const response = await model.invoke(await history.getMessages());
    const fullMessage = response.content as string;

    // Add AI response to history
    await history.addAIMessage(fullMessage);

    // Send response
    res.json({ message: fullMessage });
  } catch (error) {
    console.error("Chat error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Health check
app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});