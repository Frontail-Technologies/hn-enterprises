"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  format,
  getDay,
  isSameDay,
  parseISO,
  startOfMonth,
  subMonths,
} from "date-fns";
import { CaretLeftIcon, CaretRightIcon, ClockIcon, DownloadSimpleIcon, MapPinIcon } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { SearchableSelect } from "@/components/shared/SearchableSelect";
import { PageHeader } from "@/components/shared/PageHeader";
import { UnderlineTabs } from "@/components/shared/UnderlineTabs";
import { FullViewPortal } from "@/components/shared/table/FullViewPortal";
import { FullViewToggleButton } from "@/components/shared/table/FullViewToggleButton";
import { useIsSuperAdmin } from "@/features/auth/hooks/useIsSuperAdmin";
import { useDownloadAttendanceRegister } from "@/features/exports/hooks/useExports";
import { useUrlTab } from "@/hooks/useUrlTab";
import { cn } from "@/lib/utils";
import { attendanceKey, useAttendanceQuery, useRosterQuery } from "../hooks/useAttendance";
import type { AttendanceViewMode } from "../data/attendance.data";
import { WageRegisterView } from "./WageRegisterView";
import { AttendanceLegend } from "./attendance/AttendanceLegend";
import { AttendanceRegister } from "./attendance/AttendanceRegister";
import { AttendanceDrawer } from "./attendance/AttendanceDrawer";
import { attendanceCellClass } from "./attendance/attendance-utils";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";

type AttendanceView = "attendance" | "wages";

const ATTENDANCE_TABS: { id: AttendanceView; label: string }[] = [
  { id: "attendance", label: "Attendance" },
  { id: "wages", label: "Wage Register" },
];
const ATTENDANCE_VIEWS = ATTENDANCE_TABS.map((tab) => tab.id);

/** Attendance, and the wage register for super admins. */
export function AttendancePage() {
  // Wages are per worker across all projects, so they are not for project admins.
  const canSeeWages = useIsSuperAdmin();
  const [view, setView] = useUrlTab<AttendanceView>(ATTENDANCE_VIEWS, "attendance");
  if (!canSeeWages) return <AttendanceRegisterView />;
  const tabs = <UnderlineTabs items={ATTENDANCE_TABS} active={view} onChange={(id) => setView(id as AttendanceView)} />;
  return view === "wages" ? <WageRegisterView tabs={tabs} /> : <AttendanceRegisterView tabs={tabs} />;
}

function AttendanceRegisterView({ tabs }: { tabs?: ReactNode }) {
  const [calendarMonth, setCalendarMonth] = useState(() =>
    startOfMonth(new Date()),
  );
  const [viewMode] = useState<AttendanceViewMode>("register");
  const [selectedSupervisor, setSelectedSupervisor] = useState("all");
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [fullView, setFullView] = useState(false);
  const queryClient = useQueryClient();
  const monthRange = useMemo(
    () => ({
      from: format(startOfMonth(calendarMonth), "yyyy-MM-dd"),
      to: format(endOfMonth(calendarMonth), "yyyy-MM-dd"),
    }),
    [calendarMonth],
  );
  const { data: roster = [], isLoading: rosterLoading } = useRosterQuery("supervisor");
  const {
    data: attendanceRecords = [],
    isLoading,
    error: loadError,
  } = useAttendanceQuery(monthRange);
  const refetchRecords = () =>
    queryClient.invalidateQueries({ queryKey: attendanceKey(monthRange.from, monthRange.to) });
  const isSuperAdmin = useIsSuperAdmin();
  const downloadAttendanceRegister = useDownloadAttendanceRegister();
  const handleExportRegister = () =>
    downloadAttendanceRegister.mutate({
      month: calendarMonth.getMonth() + 1,
      year: calendarMonth.getFullYear(),
      // The supervisor picked on the page, else all.
      userId: selectedSupervisor === "all" ? undefined : selectedSupervisor,
    });

  const visibleRecords = useMemo(
    () =>
      selectedSupervisor === "all"
        ? attendanceRecords
        : attendanceRecords.filter(
            (record) => record.staffId === selectedSupervisor,
          ),
    [attendanceRecords, selectedSupervisor],
  );
  const selectedSupervisorName =
    selectedSupervisor === "all"
      ? "All Supervisors"
      : (roster.find(
          (supervisor) => supervisor.id === selectedSupervisor,
        )?.name ?? "Supervisor");
  const monthDays = useMemo(() => {
    const days = eachDayOfInterval({
      start: startOfMonth(calendarMonth),
      end: endOfMonth(calendarMonth),
    });

    return [
      ...Array.from(
        { length: getDay(startOfMonth(calendarMonth)) },
        () => null,
      ),
      ...days,
    ];
  }, [calendarMonth]);

  const selectedRecord = selectedDate
    ? visibleRecords.find((record) =>
        isSameDay(parseISO(record.date), selectedDate),
      )
    : undefined;
  const attendanceControls = (
    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
      <SearchableSelect
        value={selectedSupervisor}
        onValueChange={(value) => {
          setSelectedSupervisor(value);
          setSelectedDate(null);
          setDrawerOpen(false);
        }}
        placeholder="All Supervisors"
        className="h-8 w-full bg-card sm:w-55"
        options={[{ value: "all", label: "All Supervisors" }, ...roster.map((supervisor) => ({ value: supervisor.id, label: supervisor.name }))]}
      />
      <div data-slot="control-group" className="flex w-full items-center rounded-md border border-border bg-card sm:w-auto">
        <Button
          type="button"
          variant="ghost"
          size="icon-compact"
          onClick={() => setCalendarMonth((current) => subMonths(current, 1))}
        >
          <CaretLeftIcon size={14} />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="compact"
          className="flex-1 sm:flex-none"
          onClick={() => setCalendarMonth(startOfMonth(new Date()))}
        >
          {format(calendarMonth, "MMM yyyy")}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-compact"
          onClick={() => setCalendarMonth((current) => addMonths(current, 1))}
        >
          <CaretRightIcon size={14} />
        </Button>
      </div>
      {isSuperAdmin ? (
        <Button
          type="button"
          variant="outline"
          size="compact"
          disabled={downloadAttendanceRegister.isPending}
          onClick={handleExportRegister}
        >
          <DownloadSimpleIcon size={12} />
          {downloadAttendanceRegister.isPending ? "Exporting..." : "Export Register"}
        </Button>
      ) : null}
    </div>
  );

  return (
    <div className="space-y-5">
      <PageHeader title="Attendance" description="Daily attendance for supervisors. Click any day to mark or change it." actions={attendanceControls} />
      {tabs}

      <FullViewPortal active={fullView} onExit={() => setFullView(false)}>
        <div className={cn(fullView ? "flex min-h-0 flex-1 flex-col gap-3" : "contents")}>

      {loadError ? (
        <p className="text-sm text-destructive">
          {loadError instanceof Error ? loadError.message : "Unable to load attendance"}
        </p>
      ) : null}

      {viewMode === "register" ? (
        <AttendanceRegister
          month={calendarMonth}
          records={attendanceRecords}
          roster={roster}
          selectedSupervisor={selectedSupervisor}
          onRecordSaved={refetchRecords}
          isLoading={isLoading || rosterLoading}
          toolbarEnd={<FullViewToggleButton active={fullView} onToggle={() => setFullView((current) => !current)} />}
        />
      ) : null}

      {viewMode === "calendar" ? (
        <section className="space-y-3 rounded-card border border-border bg-card shadow-card p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <AttendanceLegend />
            <div className="text-xs font-medium text-muted-foreground">
              {isLoading ? (
                <LoadingSpinner size="sm" />
              ) : (
                <>
                  Showing attendance for{" "}
                  <span className="text-foreground">{selectedSupervisorName}</span>
                </>
              )}
            </div>
          </div>
          <div className="grid grid-cols-7 overflow-hidden rounded-md border border-border/70 bg-table-header text-xs font-semibold text-muted-foreground">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
              <div
                key={day}
                className="border-r border-border/70 px-2.5 py-2 last:border-r-0"
              >
                {day}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 overflow-hidden rounded-card border border-border bg-card shadow-card">
            {monthDays.map((day, index) => {
              if (!day) {
                return (
                  <div
                    key={`blank-${index}`}
                    className="min-h-28 border-b border-r border-border/70 bg-muted/20"
                  />
                );
              }
              const dayRecord = visibleRecords.find((record) =>
                isSameDay(parseISO(record.date), day),
              );
              const status = dayRecord?.status ?? "Not Marked";

              return (
                <button
                  key={day.toISOString()}
                  type="button"
                  onClick={() => {
                    setSelectedDate(day);
                    setDrawerOpen(true);
                  }}
                  className={cn(
                    "min-h-28 border-b border-r border-border/70 p-2.5 text-left transition-colors hover:bg-accent/45",
                    attendanceCellClass(status),
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-semibold text-foreground">
                      {format(day, "d")}
                    </span>
                    <span className="rounded-full bg-background/70 px-1.5 py-0.5 text-[11px] font-semibold text-foreground">
                      {status}
                    </span>
                  </div>
                  {dayRecord ? (
                    <div className="mt-3 space-y-1 text-xs text-muted-foreground">
                      {dayRecord.checkInTime ? (
                        <p className="flex items-center gap-1">
                          <ClockIcon size={13} />
                          {dayRecord.checkInTime}
                          {dayRecord.checkOutTime
                            ? ` - ${dayRecord.checkOutTime}`
                            : ""}
                        </p>
                      ) : null}
                      {dayRecord.latitude && dayRecord.longitude ? (
                        <p className="flex items-center gap-1 text-foreground">
                          <MapPinIcon size={13} className="text-primary" />
                          Location captured
                        </p>
                      ) : null}
                      <p className="line-clamp-2">{dayRecord.staffName}</p>
                    </div>
                  ) : (
                    <p className="mt-3 text-xs text-muted-foreground">
                      Click to mark
                    </p>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      ) : null}
        </div>
      </FullViewPortal>

      <AttendanceDrawer
        key={`${selectedDate ? format(selectedDate, "yyyy-MM-dd") : "none"}-${selectedSupervisor}`}
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        date={selectedDate}
        record={selectedRecord}
        selectedSupervisor={selectedSupervisor}
        roster={roster}
      />
    </div>
  );
}
