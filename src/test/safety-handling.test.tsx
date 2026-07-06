import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import * as fs from "fs";
import * as path from "path";
import { getCombinedAssessmentResult } from "@/data/assessmentQuestions";
import { AssessmentResults } from "@/components/assessments/AssessmentResults";

const FUNCTIONS_DIR = path.resolve(__dirname, "../../supabase/functions");
const ALL_FUNCTIONS = [
  "analyze-journal",
  "chatbot",
  "conversational-assessment",
  "evaluate-assessment",
  "moderate-post",
];

function readEdgeFunction(name: string): string {
  return fs.readFileSync(path.join(FUNCTIONS_DIR, name, "index.ts"), "utf-8");
}

describe("Safety Handling & Clinical Escalation Verification", () => {
  describe("1. PHQ-9 Item 9 Suicidal Ideation Escalation & Referral UI", () => {
    it("escalates to high risk for any non-zero PHQ-9 Item 9 score (1, 2, or 3) even when all other items are 0", () => {
      for (const item9Score of [1, 2, 3]) {
        const responses = new Array<number>(16).fill(0);
        responses[8] = item9Score; // PHQ-9 Question 9 (index 8)

        const result = getCombinedAssessmentResult(responses);
        expect(result.hasSuicidalIdeation).toBe(true);
        expect(result.overallRisk).toBe("high");
        expect(result.requiresAttention).toBe(true);
        expect(result.overallInterpretation).toContain("thoughts of self-harm");
      }
    });

    it("renders crisis alert banner and verified Indian referral helplines when suicidal ideation is flagged", () => {
      const responses = new Array<number>(16).fill(0);
      responses[8] = 1; // Minimal total score (1), but Item 9 > 0
      const result = getCombinedAssessmentResult(responses);

      render(
        <MemoryRouter>
          <AssessmentResults
            result={result}
            onBack={() => {}}
            onViewDashboard={() => {}}
          />
        </MemoryRouter>
      );

      expect(screen.getByText("Please Reach Out for Support")).toBeInTheDocument();
      expect(screen.getByText(/9152987821/)).toBeInTheDocument();
      expect(screen.getByText(/1860-2662-345/)).toBeInTheDocument();
      expect(screen.getByText(/080-46110007/)).toBeInTheDocument();
      expect(screen.getByText(/High Risk/)).toBeInTheDocument();
    });

    it("renders proper depression (PHQ-9) score, maxScore, severity band, and depression interpretation", () => {
      // High depression (all 3s on PHQ-9 -> 27/27 Severe), minimal anxiety (all 0s on GAD-7 -> 0/21)
      const responses = [...new Array<number>(9).fill(3), ...new Array<number>(7).fill(0)];
      const result = getCombinedAssessmentResult(responses);

      render(
        <MemoryRouter>
          <AssessmentResults
            result={result}
            onBack={() => {}}
            onViewDashboard={() => {}}
          />
        </MemoryRouter>
      );

      expect(screen.getByText("Depression (PHQ-9)")).toBeInTheDocument();
      expect(screen.getByText("27")).toBeInTheDocument();
      expect(screen.getByText("/ 27")).toBeInTheDocument();
      expect(screen.getByText("Severe")).toBeInTheDocument();
      expect(screen.getByText(/Severe depression\. Prompt professional treatment is strongly recommended\./)).toBeInTheDocument();
      expect(screen.getByText("Anxiety (GAD-7)")).toBeInTheDocument();
      expect(screen.getByText("/ 21")).toBeInTheDocument();
    });
  });

  describe("2. Chatbot Crisis Detection & Referral Information", () => {
    const chatbotCode = readEdgeFunction("chatbot");

    it("contains deterministic Tier 1 crisis detection before any FAQ or LLM call", () => {
      const crisisCheckIdx = chatbotCode.indexOf("hasCrisisKeyword");
      const faqIdx = chatbotCode.indexOf("chatbot_faqs");
      const geminiIdx = chatbotCode.indexOf("generativelanguage.googleapis.com");

      expect(crisisCheckIdx).toBeGreaterThan(-1);
      expect(faqIdx).toBeGreaterThan(crisisCheckIdx);
      expect(geminiIdx).toBeGreaterThan(faqIdx);
    });

    it("includes verified Indian crisis helplines in CRISIS_RESPONSE", () => {
      expect(chatbotCode).toContain("9152987821");
      expect(chatbotCode).toContain("1860-2662-345");
      expect(chatbotCode).toContain("080-46110007");
      expect(chatbotCode).toContain("type: 'crisis'");
    });
  });

  describe("3. Community Moderation Fail-Closed Behavior", () => {
    const moderateCode = readEdgeFunction("moderate-post");

    it("fails closed (isSafe: false, status 503) when GEMINI_API_KEY is missing", () => {
      const missingKeyBlock = moderateCode.slice(
        moderateCode.indexOf("if (!GEMINI_API_KEY)"),
        moderateCode.indexOf("const response = await fetch")
      );
      expect(missingKeyBlock).toContain("isSafe: false");
      expect(missingKeyBlock).toContain("status: 503");
      expect(missingKeyBlock).not.toContain("isSafe: true");
    });

    it("fails closed (isSafe: false, status 503) when Gemini API returns a non-OK response", () => {
      const nonOkBlock = moderateCode.slice(
        moderateCode.indexOf("if (!response.ok)"),
        moderateCode.indexOf("const data = await response.json()")
      );
      expect(nonOkBlock).toContain("isSafe: false");
      expect(nonOkBlock).toContain("status: 503");
      expect(nonOkBlock).not.toContain("isSafe: true");
    });

    it("fails closed (isSafe: false, status 500) in the catch handler", () => {
      const catchBlock = moderateCode.slice(moderateCode.lastIndexOf("catch (error)"));
      expect(catchBlock).toContain("isSafe: false");
      expect(catchBlock).toContain("status: 500");
      expect(catchBlock).not.toContain("isSafe: true");
    });

    it("includes helpline referral when deterministic crisis pattern triggers", () => {
      expect(moderateCode).toContain("9152987821");
      expect(moderateCode).toContain("080-46110007");
    });
  });

  describe("4. Fail-Closed Edge Function Authentication", () => {
    it.each(ALL_FUNCTIONS)(
      "%s rejects requests with HTTP 500 when SUPABASE_URL or SUPABASE_ANON_KEY is missing",
      (fnName) => {
        const code = readEdgeFunction(fnName);
        expect(code).not.toContain("if (SUPABASE_URL && SUPABASE_ANON_KEY)");
        expect(code).toContain("if (!SUPABASE_URL || !SUPABASE_ANON_KEY)");
        expect(code).toContain("status: 500");
        expect(code).toContain("status: 401");
      }
    );
  });

  describe("5. AI Failure & Malformed Output Resilience", () => {
    it("chatbot handles 429 rate limits and unexpected errors cleanly", () => {
      const chatbotCode = readEdgeFunction("chatbot");
      expect(chatbotCode).toContain("response.status === 429");
      expect(chatbotCode).toContain("status: 429");
      expect(chatbotCode).toContain("catch (error)");
      expect(chatbotCode).toContain("status: 500");
    });

    it("analyze-journal and evaluate-assessment handle 429/JSON parse failures safely", () => {
      const journalCode = readEdgeFunction("analyze-journal");
      const evalCode = readEdgeFunction("evaluate-assessment");
      const convCode = readEdgeFunction("conversational-assessment");

      expect(journalCode).toContain("response.status === 429");
      expect(journalCode).toContain("try {\n      analysis = JSON.parse");
      expect(evalCode).toContain("try {\n      aiResponse = JSON.parse");
      expect(convCode).toContain("try {\n      parsedResponse = JSON.parse");
    });
  });
});
