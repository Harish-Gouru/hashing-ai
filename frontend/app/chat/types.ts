export type Source =
  | {
      type: "document";
      file_name: string;
      page_number: number;
      content: string;
    }
  | {
      type: "database";
      sql: string;
      columns: string[];
      rows: string[][];
      more_rows: boolean;
    }
  | {
      type: "web";
      title: string;
      url: string;
    };

/** Where an answer came from. */
export type AnswerKind = "company" | "general" | "web";

export type ChatMessage = {
  id: number;
  question: string;
  answer: string;
  found: boolean;
  kind: AnswerKind;
  sources: Source[];
  feedback: number | null;
  answer_status: "still_true" | "changed" | "cannot_check" | null;
  hidden: boolean;
};

export type ChatSummary = {
  id: number;
  title: string;
  updated_at: string;
  match?: string | null;
};

export type ChatDetail = {
  id: number;
  title: string;
  share_token: string | null;
  messages: ChatMessage[];
};
