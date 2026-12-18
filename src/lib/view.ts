import type { RecipeDoc } from "./recipe";
export type Card = {
  id: string;
  title: string;
  cookName: string;
  cookRelation: string;
  status: string;
  createdAt: string;
  answeredAt?: string;
  hero?: string;
};
export type Notebook = {
  id: string;
  title: string;
  cookName: string;
  cookRelation: string;
  status: string;
  revision: number;
  failureReason?: string;
  doc?: RecipeDoc;
  video?: string;
  captions?: string;
  alignmentUrl?: string;
  images: Record<string, string>;
  audio?: Record<string, string>;
  hasAnswerLink?: boolean;
  videoRemoved?: boolean;
  purposes?: { recipe: true; family: boolean; keepVideo: boolean };
  hasShare?: boolean;
  /** Settings of the live family link, when it was made with face blurring. */
  share?: { expiresAt: number; clips: boolean; faces: number; images: number };
  role?: "owner" | "editor" | "viewer";
  familyId?: string;
  credit?: {
    creator: string;
    work: string;
    source: string;
    license: string;
    licenseUrl: string;
    changes: string;
  };
};
export type Stage = { name: string; start: number; end?: number };
export type Transfer = {
  id: string;
  partSize: number;
  urls: string[];
  done: { PartNumber: number; ETag: string }[];
};
