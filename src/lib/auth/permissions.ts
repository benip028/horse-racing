import type { MemberFeature } from "@/lib/auth/access";
import { MEMBER_FEATURES } from "@/lib/auth/access";

export type ProfilePermissions = {
  allow?: MemberFeature[];
  deny?: MemberFeature[];
};

const FEATURE_SET = new Set<string>(MEMBER_FEATURES);

function uniqueFeatures(raw: unknown): MemberFeature[] {
  if (!Array.isArray(raw)) return [];
  const out: MemberFeature[] = [];
  for (const item of raw) {
    if (typeof item === "string" && FEATURE_SET.has(item)) {
      if (!out.includes(item as MemberFeature)) {
        out.push(item as MemberFeature);
      }
    }
  }
  return out;
}

export function parseProfilePermissions(raw: unknown): ProfilePermissions {
  if (!raw || typeof raw !== "object") return {};
  const o = raw as Record<string, unknown>;
  const allow = uniqueFeatures(o.allow);
  const deny = uniqueFeatures(o.deny);
  const result: ProfilePermissions = {};
  if (allow.length) result.allow = allow;
  if (deny.length) result.deny = deny;
  return result;
}

export function normalizeProfilePermissions(
  input: ProfilePermissions | null | undefined,
): ProfilePermissions {
  const allow = uniqueFeatures(input?.allow);
  const deny = uniqueFeatures(input?.deny);
  const result: ProfilePermissions = {};
  if (allow.length) result.allow = allow;
  if (deny.length) result.deny = deny;
  return result;
}