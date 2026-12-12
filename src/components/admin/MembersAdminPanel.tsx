"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  MEMBER_FEATURE_LABEL,
  MEMBER_FEATURES,
  type MemberFeature,
} from "@/lib/auth/access";
import { PLAN_LABEL, type MemberPlan } from "@/lib/auth/membership";
import type { ProfilePermissions } from "@/lib/auth/permissions";

type MemberRow = {
  id: string;
  email: string | null;
  displayName: string | null;
  plan: MemberPlan;
  permissions: ProfilePermissions;
  createdAt: string;
  updatedAt: string;
};

const PLANS: MemberPlan[] = ["free", "pro", "admin"];

export default function MembersAdminPanel() {
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [total, setTotal] = useState(0);
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [createEmail, setCreateEmail] = useState("");
  const [createPassword, setCreatePassword] = useState("");
  const [createName, setCreateName] = useState("");
  const [createPlan, setCreatePlan] = useState<MemberPlan>("free");
  const [creating, setCreating] = useState(false);

  const [editId, setEditId] = useState<string | null>(null);
  const [editPlan, setEditPlan] = useState<MemberPlan>("free");
  const [editName, setEditName] = useState("");
  const [editAllow, setEditAllow] = useState<MemberFeature[]>([]);
  const [editDeny, setEditDeny] = useState<MemberFeature[]>([]);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const editing = useMemo(
    () => members.find((m) => m.id === editId) ?? null,
    [members, editId],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (search) params.set("q", search);
      const res = await fetch(`/api/admin/members?${params}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "載入失敗");
      setMembers(data.members ?? []);
      setTotal(data.total ?? 0);
    } catch (e) {
      setError(e instanceof Error ? e.message : "載入失敗");
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    void load();
  }, [load]);

  function openEdit(member: MemberRow) {
    setEditId(member.id);
    setEditPlan(member.plan);
    setEditName(member.displayName ?? "");
    setEditAllow([...(member.permissions.allow ?? [])]);
    setEditDeny([...(member.permissions.deny ?? [])]);
    setNote(null);
  }

  function closeEdit() {
    setEditId(null);
  }

  function toggleFeature(
    list: MemberFeature[],
    feature: MemberFeature,
    setList: (v: MemberFeature[]) => void,
  ) {
    if (list.includes(feature)) {
      setList(list.filter((f) => f !== feature));
    } else {
      setList([...list, feature]);
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setNote(null);
    setError(null);
    try {
      const res = await fetch("/api/admin/members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: createEmail,
          password: createPassword,
          displayName: createName || undefined,
          plan: createPlan,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "建立失敗");
      setCreateOpen(false);
      setCreateEmail("");
      setCreatePassword("");
      setCreateName("");
      setCreatePlan("free");
      setNote(`已建立 ${data.member.email ?? data.member.id}`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "建立失敗");
    } finally {
      setCreating(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!editId) return;
    setSaving(true);
    setNote(null);
    setError(null);
    try {
      const permissions: ProfilePermissions = {};
      if (editAllow.length) permissions.allow = editAllow;
      if (editDeny.length) permissions.deny = editDeny;

      const res = await fetch(`/api/admin/members/${editId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plan: editPlan,
          displayName: editName,
          permissions,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "儲存失敗");
      setNote("已更新會員");
      closeEdit();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "儲存失敗");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!editId || !editing) return;
    if (
      !window.confirm(
        `確定刪除 ${editing.email ?? editing.id}？此操作無法復原。`,
      )
    ) {
      return;
    }
    setDeleting(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/members/${editId}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "刪除失敗");
      setNote("已刪除會員");
      closeEdit();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "刪除失敗");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-1 flex-col gap-2 sm:max-w-md sm:flex-row">
          <label className="flex-1 text-sm">
            <span className="font-medium text-zinc-700">搜尋</span>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="電郵或暱稱"
              className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2"
            />
          </label>
          <button
            type="button"
            onClick={() => setSearch(q.trim())}
            className="rounded-lg bg-zinc-800 px-4 py-2 text-sm font-semibold text-white"
          >
            查詢
          </button>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white"
        >
          新增會員
        </button>
      </section>

      {error && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}
        </p>
      )}
      {note && (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          {note}
        </p>
      )}

      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
        <table className="min-w-full text-sm">
          <thead className="bg-zinc-50 text-xs uppercase text-zinc-500">
            <tr>
              <th className="px-4 py-3 text-left">電郵</th>
              <th className="px-4 py-3 text-left">暱稱</th>
              <th className="px-4 py-3 text-left">方案</th>
              <th className="px-4 py-3 text-left">權限覆寫</th>
              <th className="px-4 py-3 text-right">操作</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-zinc-500">
                  載入中…
                </td>
              </tr>
            ) : members.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-zinc-500">
                  沒有符合的會員（共 {total} 人）
                </td>
              </tr>
            ) : (
              members.map((m) => (
                <tr key={m.id} className="border-t border-zinc-100">
                  <td className="px-4 py-3">{m.email ?? "—"}</td>
                  <td className="px-4 py-3">{m.displayName ?? "—"}</td>
                  <td className="px-4 py-3">{PLAN_LABEL[m.plan]}</td>
                  <td className="px-4 py-3 text-xs text-zinc-600">
                    {(m.permissions.allow?.length ?? 0) > 0 && (
                      <span className="mr-2 text-emerald-700">
                        +{m.permissions.allow?.length} 開放
                      </span>
                    )}
                    {(m.permissions.deny?.length ?? 0) > 0 && (
                      <span className="text-red-700">
                        −{m.permissions.deny?.length} 關閉
                      </span>
                    )}
                    {!m.permissions.allow?.length && !m.permissions.deny?.length && (
                      <span>依方案</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => openEdit(m)}
                      className="font-semibold text-emerald-700 underline"
                    >
                      編輯
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        {!loading && total > members.length && (
          <p className="border-t border-zinc-100 px-4 py-2 text-xs text-zinc-500">
            顯示 {members.length} / {total}；請用搜尋縮小範圍。
          </p>
        )}
      </div>

      {createOpen && (
        <Modal title="新增會員" onClose={() => setCreateOpen(false)}>
          <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
            <Field label="電郵" required>
              <input
                type="email"
                required
                value={createEmail}
                onChange={(e) => setCreateEmail(e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="密碼（至少 8 字）" required>
              <input
                type="password"
                required
                minLength={8}
                value={createPassword}
                onChange={(e) => setCreatePassword(e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="暱稱">
              <input
                value={createName}
                onChange={(e) => setCreateName(e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="方案">
              <PlanSelect value={createPlan} onChange={setCreatePlan} />
            </Field>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg border border-zinc-300 px-4 py-2 text-sm"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={creating}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
              >
                {creating ? "建立中…" : "建立"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {editId && editing && (
        <Modal title={`編輯：${editing.email ?? editing.id}`} onClose={closeEdit}>
          <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
            <Field label="暱稱">
              <input
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="方案">
              <PlanSelect value={editPlan} onChange={setEditPlan} />
            </Field>

            <div>
              <p className="text-sm font-semibold text-zinc-900">功能權限</p>
              <p className="mt-1 text-xs text-zinc-500">
                方案為預設；「額外開放」可讓免費會員使用單項高階功能，「強制關閉」可禁止特定功能。
              </p>
              <div className="mt-3 grid gap-4 sm:grid-cols-2">
                <FeatureCheckList
                  title="額外開放"
                  tone="allow"
                  selected={editAllow}
                  onToggle={(f) =>
                    toggleFeature(editAllow, f, setEditAllow)
                  }
                />
                <FeatureCheckList
                  title="強制關閉"
                  tone="deny"
                  selected={editDeny}
                  onToggle={(f) => toggleFeature(editDeny, f, setEditDeny)}
                />
              </div>
              <button
                type="button"
                className="mt-2 text-xs text-zinc-500 underline"
                onClick={() => {
                  setEditAllow([]);
                  setEditDeny([]);
                }}
              >
                清除覆寫（僅依方案）
              </button>
            </div>

            <div className="flex flex-wrap justify-between gap-2 border-t border-zinc-100 pt-4">
              <button
                type="button"
                onClick={() => void handleDelete()}
                disabled={deleting}
                className="rounded-lg border border-red-300 px-4 py-2 text-sm font-semibold text-red-800 disabled:opacity-60"
              >
                {deleting ? "刪除中…" : "刪除帳戶"}
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={closeEdit}
                  className="rounded-lg border border-zinc-300 px-4 py-2 text-sm"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {saving ? "儲存中…" : "儲存"}
                </button>
              </div>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

const inputClass =
  "mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm";

function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        className="absolute inset-0 bg-black/40"
        aria-label="關閉"
        onClick={onClose}
      />
      <div className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-zinc-200 bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-start justify-between gap-2">
          <h2 className="text-lg font-bold text-zinc-900">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="text-zinc-500"
            aria-label="關閉"
          >
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Field({
  label,
  children,
  required,
}: {
  label: string;
  children: React.ReactNode;
  required?: boolean;
}) {
  return (
    <label className="block text-sm">
      <span className="font-medium text-zinc-700">
        {label}
        {required ? " *" : ""}
      </span>
      {children}
    </label>
  );
}

function PlanSelect({
  value,
  onChange,
}: {
  value: MemberPlan;
  onChange: (p: MemberPlan) => void;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value as MemberPlan)}
      className={inputClass}
    >
      {PLANS.map((p) => (
        <option key={p} value={p}>
          {PLAN_LABEL[p]}
        </option>
      ))}
    </select>
  );
}

function FeatureCheckList({
  title,
  tone,
  selected,
  onToggle,
}: {
  title: string;
  tone: "allow" | "deny";
  selected: MemberFeature[];
  onToggle: (f: MemberFeature) => void;
}) {
  const border =
    tone === "allow" ? "border-emerald-200 bg-emerald-50/50" : "border-red-200 bg-red-50/50";
  return (
    <div className={`rounded-lg border p-3 ${border}`}>
      <p className="text-xs font-semibold uppercase text-zinc-600">{title}</p>
      <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto text-sm">
        {MEMBER_FEATURES.map((f) => (
          <li key={f}>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={selected.includes(f)}
                onChange={() => onToggle(f)}
              />
              <span>{MEMBER_FEATURE_LABEL[f]}</span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}