// Shared serialized types for the Templates screens (server → client boundary).
// Date fields are pre-serialized to ISO strings so these are safe to pass as RSC
// props and server-action return values without leaking Prisma models.

export type TemplateRow = {
  id: string;
  name: string;
  type: string;
  subject: string | null;
  bodyHtml: string;
  bodyText: string | null;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
};
