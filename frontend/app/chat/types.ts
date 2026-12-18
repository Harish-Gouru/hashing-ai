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
    };

export type ChatMessage = {
  id: number;
  question: string;
  answer: string;
  found: boolean;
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
