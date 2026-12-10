import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Search, MapPin, Filter, Inbox, Trash2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { RequireAuth } from "@/components/RequireAuth";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useI18n } from "@/lib/i18n";
import { type DetectionRecord } from "@/data/mock";
import { getUserHistory, deleteDetectionRecord } from "@/lib/firebaseService";
import { useAuth } from "@/lib/auth";
import { DensityBadge } from "./dashboard";

export const Route = createFileRoute("/history/")({
  head: () => ({
    meta: [
      { title: "History — AgriScan AI" },
      { name: "description", content: "All your past weed detection records." },
    ],
  }),
  component: () => (
    <RequireAuth>
      <HistoryPage />
    </RequireAuth>
  ),
});

function getRecordSortKey(r: DetectionRecord): string {
  return r.createdAtIso || `${r.date}T${r.time || "00:00"}`;
}

function HistoryPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [records, setRecords] = useState<DetectionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [weed, setWeed] = useState("all");
  const [density, setDensity] = useState("all");
  const [sort, setSort] = useState<"new" | "old">("new");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (user) {
      setLoading(true);
      getUserHistory(user.id)
        .then((data) => {
          if (!cancelled) setRecords(data);
        })
        .catch((err) => {
          console.error("History load failed:", err);
          if (!cancelled) toast.error("Failed to load detection history.");
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    } else {
      setLoading(false);
    }
    return () => {
      cancelled = true;
    };
  }, [user]);

  // Build filter options dynamically from actual saved records
  const weedOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of records) {
      const key = r.weedName.trim();
      if (key && !map.has(key.toLowerCase())) {
        map.set(key.toLowerCase(), key);
      }
    }
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
  }, [records]);

  const confirmDelete = async () => {
    if (!user || !pendingDeleteId) return;
    const recordId = pendingDeleteId;
    setPendingDeleteId(null);

    try {
      setDeletingId(recordId);
      await deleteDetectionRecord(user.id, recordId);
      setRecords((prev) => prev.filter((r) => r.id !== recordId));
      toast.success("Record deleted");
    } catch (err) {
      console.error("Delete error:", err);
      toast.error("Failed to delete record");
    } finally {
      setDeletingId(null);
    }
  };

  const filtered = useMemo(() => {
    const qLower = q.trim().toLowerCase();
    let list = records.filter((r) => {
      if (
        qLower &&
        !r.weedName.toLowerCase().includes(qLower) &&
        !(r.scientificName || "").toLowerCase().includes(qLower) &&
        !(r.location?.name || "").toLowerCase().includes(qLower)
      ) {
        return false;
      }
      if (weed !== "all" && r.weedName.trim().toLowerCase() !== weed) return false;
      if (density !== "all" && r.density !== density) return false;
      return true;
    });
    list = [...list].sort((a, b) => {
      const cmp = getRecordSortKey(a).localeCompare(getRecordSortKey(b));
      return sort === "new" ? -cmp : cmp;
    });
    return list;
  }, [records, q, weed, density, sort]);

  return (
    <div className="space-y-6">
      <Card className="p-4">
        <div className="grid gap-3 lg:grid-cols-[1fr_auto_auto_auto]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder={t("searchPlaceholder")}
              className="pl-9"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <Select value={weed} onValueChange={setWeed}>
            <SelectTrigger className="w-full lg:w-52">
              <Filter className="mr-2 h-3.5 w-3.5" />
              <SelectValue placeholder={t("filterWeed")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All weeds</SelectItem>
              {weedOptions.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={density} onValueChange={setDensity}>
            <SelectTrigger className="w-full lg:w-44">
              <SelectValue placeholder={t("filterDensity")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All densities</SelectItem>
              <SelectItem value="Low">{t("low")}</SelectItem>
              <SelectItem value="Medium">{t("medium")}</SelectItem>
              <SelectItem value="High">{t("high")}</SelectItem>
            </SelectContent>
          </Select>
          <Select value={sort} onValueChange={(v) => setSort(v as "new" | "old")}>
            <SelectTrigger className="w-full lg:w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="new">{t("sortNewest")}</SelectItem>
              <SelectItem value="old">{t("sortOldest")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </Card>

      {loading ? (
        <Card className="grid place-items-center p-12 text-center text-muted-foreground">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="mt-3 text-sm">Loading detection history...</p>
        </Card>
      ) : filtered.length === 0 ? (
        <Card className="grid place-items-center p-12 text-center">
          <Inbox className="h-10 w-10 text-muted-foreground" />
          <p className="mt-3 font-medium">{t("noRecords")}</p>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((r) => (
            <Link
              key={r.id}
              to="/history/$id"
              params={{ id: r.id }}
              className="group overflow-hidden rounded-2xl border bg-card transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-elegant"
            >
              <div className="relative aspect-video overflow-hidden">
                <img
                  src={r.image}
                  alt={r.weedName}
                  className="h-full w-full object-cover transition-transform group-hover:scale-105"
                />
                <div className="absolute right-2 top-2 flex items-center gap-1.5">
                  <DensityBadge d={r.density} />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setPendingDeleteId(r.id);
                    }}
                    disabled={deletingId === r.id}
                    className="grid h-7 w-7 place-items-center rounded-full bg-background/80 text-muted-foreground shadow-sm backdrop-blur transition-all hover:bg-destructive hover:text-destructive-foreground"
                    title="Delete record"
                    aria-label="Delete record"
                  >
                    {deletingId === r.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>
              <div className="space-y-2 p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="truncate font-semibold">{r.weedName}</h3>
                  <span className="text-xs font-semibold text-primary">{r.confidence}%</span>
                </div>
                <div className="flex items-center gap-1 text-xs text-muted-foreground">
                  <MapPin className="h-3 w-3" />
                  <span className="truncate">{r.location?.name || "Unknown location"}</span>
                </div>
                <div className="text-xs text-muted-foreground">
                  {r.date} · {r.time}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      <AlertDialog
        open={!!pendingDeleteId}
        onOpenChange={(open) => !open && setPendingDeleteId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete scan record?</AlertDialogTitle>
            <AlertDialogDescription>
              This action permanently removes this detection record from your history and cannot be
              undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
