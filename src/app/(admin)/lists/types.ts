// Shared serialized types for the Lists screens (server → client boundary).
// All Date fields are pre-serialized to ISO strings so these are safe to pass
// as RSC props and server-action return values without Prisma model leaking.

export type MemberCounts = {
  confirmed: number;
  unconfirmed: number;
  unsubscribed: number;
  total: number;
};

export type ListRow = {
  id: string;
  name: string;
  description: string | null;
  type: string;
  optIn: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
  memberCounts: MemberCounts;
};

export type MemberRow = {
  id: string;
  listId: string;
  contactId: string;
  status: string;
  subscribedAt: string;
  unsubscribedAt: string | null;
  contact: {
    id: string;
    email: string;
    name: string | null;
    status: string;
  };
};

export type ContactRow = {
  id: string;
  email: string;
  name: string | null;
  status: string;
};
