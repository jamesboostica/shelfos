import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { AlertCircle, BarChart3, CloudOff, Cloud, LogOut, Package, RefreshCw, ScanLine, User, Wallet, Lock } from "lucide-react";
import { ShelfOSLogo } from "@/components/brand/Logo";
import { PinDialog } from "@/components/PinDialog";
import { RegisterPreloader } from "@/components/pos/RegisterPreloader";
import { DailyPinLock } from "@/components/auth/DailyPinLock";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useShelfOS } from "@/lib/shelfos-store";
import { clockTime, kes } from "@/lib/format";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/pos", label: "Register", icon: ScanLine, managerOnly: false },
  { to: "/inventory", label: "Inventory", icon: Package, managerOnly: false },
  { to: "/shifts", label: "Shifts", icon: Wallet, managerOnly: false },
  { to: "/dashboard", label: "Reports", icon: BarChart3, managerOnly: true },
] as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  const { role, setRole, online, syncing, queuedCount, syncError, pendingOrders, syncNow, shift, user, profile, authChecked, hasCachedSession, signOut, unlocked, unlock, lock, queue, storagePersisted } =
    useShelfOS();

  const [pinOpen, setPinOpen] = useState(false);
  const [now, setNow] = useState(() => clockTime());
  const { pathname } = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const t = setInterval(() => setNow(clockTime()), 15000);
    return () => clearInterval(t);
  }, []);

  // Public routes that never require a signed-in user.
  const isPublicRoute = pathname === "/login" || pathname === "/reset-password";

  // Route guard: everything except public routes requires a signed-in user.
  useEffect(() => {
    if (!isPublicRoute && authChecked && !user) {
      void navigate({ to: "/login", replace: true });
    }
  }, [isPublicRoute, authChecked, user, navigate]);

  const synced = online && queuedCount === 0 && !syncError;
  const queuedValue = pendingOrders.reduce((s, o) => s + o.total_amount, 0);
  const retryAt = queue.nextRetryAt
    ? new Date(queue.nextRetryAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : null;

  // Public screens render bare — no register chrome around them.
  if (isPublicRoute) return <>{children}</>;

  // While the session is being verified, open instantly if this device was
  // signed in before; the real session check reconciles in the background.
  // Signed-out users (verified) are held here while they redirect to /login.
  if (!user && (authChecked || !hasCachedSession)) return <RegisterPreloader done={false} />;

  const displayName =
    profile?.full_name ||
    (user?.user_metadata?.["full_name"] as string | undefined) ||
    user?.email ||
    "Staff";
  const avatarUrl =
    profile?.avatar_url || (user?.user_metadata?.["avatar_url"] as string | undefined);

  // Signed in, but the till still needs the access PIN for this session.
  if (!unlocked) {
    return <DailyPinLock name={profile?.full_name ?? undefined} onUnlock={unlock} />;
  }


  const handleSignOut = async () => {
    await signOut();
    void navigate({ to: "/login", replace: true });
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 border-b border-border bg-card">
        <div className="flex items-center gap-2 px-3 py-2 lg:gap-3 lg:px-6 lg:py-2.5">
          <span className="lg:hidden">
            <ShelfOSLogo compact />
          </span>
          <span className="hidden lg:block">
            <ShelfOSLogo />
          </span>

          <div className="lg:mx-auto">
            <Popover>
              <PopoverTrigger asChild>
                <button
                  aria-label={
                    syncing
                      ? `Syncing ${queuedCount} pending changes`
                      : synced
                        ? "Cloud synced"
                        : online
                          ? `${queue.retrying} changes waiting to retry`
                          : `${queuedCount} changes saved offline`
                  }
                  className={cn(
                    "flex h-10 touch-target items-center justify-center gap-2 rounded-full border px-3 text-xs font-semibold lg:h-9",
                    syncing
                      ? "border-brand/30 bg-brand-soft text-accent-foreground"
                      : synced
                        ? "border-success/30 bg-success-soft text-success"
                        : "border-warning/30 bg-warning-soft text-warning",
                  )}
                >
                  {syncing ? (
                    <>
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                      <span className="num lg:hidden">{queuedCount}</span>
                      <span className="num hidden lg:inline">
                        Syncing {queuedCount} order{queuedCount === 1 ? "" : "s"}…
                      </span>
                    </>
                  ) : synced ? (
                    <>
                      <span className="pulse-dot h-2 w-2 rounded-full bg-success text-success" />
                      <Cloud className="h-3.5 w-3.5" />
                      <span className="hidden lg:inline">Online (Cloud Synced)</span>
                    </>
                  ) : (
                    <>
                      <span className="pulse-dot h-2 w-2 rounded-full bg-warning text-warning" />
                      {online ? <AlertCircle className="h-3.5 w-3.5" /> : <CloudOff className="h-3.5 w-3.5" />}
                      <span className="num lg:hidden">{queuedCount}</span>
                      <span className="num hidden lg:inline">
                        {online ? `Retry needed (${queuedCount} pending)` : `Offline Mode (${queuedCount} pending)`}
                      </span>
                    </>
                  )}
                </button>
              </PopoverTrigger>
              <PopoverContent align="center" className="w-80">
                <p className="text-sm font-bold text-navy">Pending sync</p>
                <p className="num mt-0.5 text-xs text-muted-foreground">
                  {queue.byType["order"] ?? 0} sale{(queue.byType["order"] ?? 0) === 1 ? "" : "s"} · {kes(queuedValue)} in queued sales
                </p>
                {queue.pending > 0 && (
                  <p className="num mt-1 text-xs text-muted-foreground">
                    {queue.pending} change{queue.pending === 1 ? "" : "s"} saved on this device
                    {queue.oldestDays > 0
                      ? ` · oldest ${queue.oldestDays} day${queue.oldestDays === 1 ? "" : "s"} old`
                      : ""}
                  </p>
                )}
                {Object.keys(queue.byType).length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                    {Object.entries(queue.byType).map(([type, count]) => (
                      <span key={type} className="num">
                        {type.replaceAll("_", " ")}: {count}
                      </span>
                    ))}
                  </div>
                )}
                <div className="mt-3 max-h-40 space-y-1 overflow-y-auto">
                  {pendingOrders.map((o) => (
                    <div key={o.local_id} className="num flex justify-between text-xs">
                      <span className="text-muted-foreground">{o.local_id}</span>
                      <span className="font-semibold text-navy">{kes(o.total_amount)}</span>
                    </div>
                  ))}
                  {queue.pending === 0 && !syncError && (
                    <p className="text-xs text-muted-foreground">
                      Everything on this till is backed up.
                    </p>
                  )}
                </div>
                <p className="mt-3 rounded-lg bg-secondary px-2.5 py-2 text-[11px] leading-snug text-muted-foreground">
                  {storagePersisted
                    ? "Protected storage on — sales keep saving here for days without internet and upload automatically when it returns."
                    : "Sales keep saving on this device without internet and upload automatically when it returns."}
                  {queue.stuck > 0 && (
                    <span className="mt-1 block font-semibold text-warning">
                      {queue.stuck} change{queue.stuck === 1 ? "" : "s"} have retried repeatedly — nothing is lost.
                    </span>
                  )}
                </p>
                {queue.retrying > 0 && (
                  <div className="mt-2 rounded-md border border-warning/30 bg-warning-soft px-2.5 py-2 text-xs text-warning">
                    <p className="font-semibold">
                      {queue.retrying} change{queue.retrying === 1 ? " is" : "s are"} waiting to retry.
                    </p>
                    <p className="mt-0.5">
                      {retryAt ? `Automatic retry at ${retryAt}.` : "A retry can run now."} Use Sync now to retry immediately.
                    </p>
                  </div>
                )}
                {(queue.lastError || syncError) && (
                  <p className="mt-2 break-words text-xs text-destructive">
                    Latest sync issue: {queue.lastError || syncError}
                  </p>
                )}
                <Button
                  className="touch-target mt-3 w-full"
                  disabled={!online || (queue.pending === 0 && !syncError) || syncing}
                  onClick={syncNow}
                >
                  <RefreshCw className={cn("mr-2 h-4 w-4", syncing && "animate-spin")} />
                  {syncing ? "Syncing…" : "Sync now"}
                </Button>
              </PopoverContent>
            </Popover>
          </div>

          <div className="ml-auto flex items-center gap-2 lg:gap-3">
            <span
              className={cn(
                "hidden rounded-full border px-3 py-1.5 text-xs font-semibold sm:inline-flex",
                shift
                  ? "border-success/30 bg-success-soft text-success"
                  : "border-border bg-secondary text-muted-foreground",
              )}
            >
              {shift ? "Active Register" : "No Open Shift"}
            </span>

            <div className="flex items-center rounded-full border border-border bg-secondary p-1">
              <button
                onClick={() => setRole("cashier")}
                className={cn(
                  "rounded-full px-2.5 py-1.5 text-xs font-semibold transition-colors lg:px-3",
                  role === "cashier" ? "bg-navy text-navy-foreground" : "text-muted-foreground",
                )}
              >
                Cashier
              </button>
              <button
                onClick={() => (role === "manager" ? undefined : setPinOpen(true))}
                className={cn(
                  "flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-semibold transition-colors lg:px-3",
                  role === "manager" ? "bg-brand text-brand-foreground" : "text-muted-foreground",
                )}
              >
                {role !== "manager" && <Lock className="h-3 w-3" />}
                Manager
              </button>
            </div>

            {user || hasCachedSession ? (
              <Popover>
                <PopoverTrigger asChild>
                  <button
                    aria-label={`Account — ${displayName}`}
                    className="touch-target flex items-center justify-center rounded-full"
                  >
                    {avatarUrl ? (
                      <img
                        src={avatarUrl}
                        alt={displayName}
                        className="h-9 w-9 rounded-full border border-border object-cover"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-navy text-xs font-bold text-navy-foreground">
                        {displayName.slice(0, 1).toUpperCase()}
                      </span>
                    )}
                  </button>
                </PopoverTrigger>
                <PopoverContent align="end" className="w-56">
                  <div className="flex items-center gap-3">
                    {avatarUrl ? (
                      <img
                        src={avatarUrl}
                        alt={displayName}
                        className="h-10 w-10 rounded-full border border-border object-cover"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-navy text-sm font-bold text-navy-foreground">
                        {displayName.slice(0, 1).toUpperCase()}
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-navy">{displayName}</p>
                      <p className="truncate text-xs capitalize text-muted-foreground">
                        {role} · {user?.email ?? "This device"}
                      </p>
                    </div>
                  </div>
                  <Button
                    variant="secondary"
                    className="touch-target mt-3 w-full"
                    onClick={lock}
                  >
                    <Lock className="mr-2 h-4 w-4" />
                    Lock register
                  </Button>
                  <Button
                    variant="outline"
                    className="touch-target mt-2 w-full"
                    onClick={() => void handleSignOut()}
                  >
                    <LogOut className="mr-2 h-4 w-4" />
                    Log Out
                  </Button>

                </PopoverContent>
              </Popover>
            ) : (
              <Button
                asChild
                variant="ghost"
                size="sm"
                className="touch-target gap-1.5 text-muted-foreground hover:text-navy"
                title="Sign in"
              >
                <Link to="/login">
                  <User className="h-4 w-4" />
                  <span className="hidden lg:inline">Sign in</span>
                </Link>
              </Button>
            )}

            <span className="num hidden text-sm font-semibold text-navy sm:inline">{now}</span>
          </div>
        </div>

        <nav className="flex gap-1 overflow-x-auto border-t border-border bg-navy px-2 py-1.5 lg:px-4">
          {NAV.filter((n) => !n.managerOnly || role === "manager").map((item) => {
            const active = pathname.startsWith(item.to);
            return (
              <Button
                key={item.to}
                asChild
                variant="ghost"
                className={cn(
                  "touch-target shrink-0 rounded-lg px-4 text-sm font-semibold text-navy-foreground/70 hover:bg-navy-muted hover:text-navy-foreground",
                  active && "bg-brand text-brand-foreground hover:bg-brand hover:text-brand-foreground",
                )}
              >
                <Link to={item.to}>
                  <item.icon className="mr-2 h-4 w-4" />
                  {item.label}
                </Link>
              </Button>
            );
          })}
        </nav>
      </header>

      <main>{children}</main>

      <PinDialog open={pinOpen} onOpenChange={setPinOpen} onSuccess={() => setRole("manager")} />
    </div>
  );
}
