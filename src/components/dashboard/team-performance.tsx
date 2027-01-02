"use client";

import { useState } from "react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CalendarRange } from "@/components/ui/calendar-range";

interface TeamMember {
  name: string;
  role: string;
  eventsToday: number;
  status: "active" | "idle" | "offline";
}

interface TeamPerformanceProps {
  members: TeamMember[];
}

export function TeamPerformance({ members }: TeamPerformanceProps) {
  const [comparisonPeriod, setComparisonPeriod] = useState<{
    startDate: Date;
    endDate: Date;
  }>();

  const statusVariant = {
    active: "success" as const,
    idle: "warning" as const,
    offline: "neutral" as const,
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle>Team Activity</CardTitle>
          <div className="flex items-center gap-2">
            <span className="text-xs text-gray-500">Compare to</span>
            <CalendarRange
              startDate={comparisonPeriod?.startDate}
              endDate={comparisonPeriod?.endDate}
              onChange={setComparisonPeriod}
            />
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {members.map((member) => (
            <div
              key={member.name}
              className="flex items-center justify-between rounded-md border border-gray-100 px-3 py-2"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-100 text-xs font-medium text-gray-600">
                  {member.name
                    .split(" ")
                    .map((n) => n[0])
                    .join("")}
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-900">
                    {member.name}
                  </p>
                  <p className="text-xs text-gray-500">{member.role}</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-sm text-gray-600">
                  {member.eventsToday} events
                </span>
                <Badge variant={statusVariant[member.status]}>
                  {member.status}
                </Badge>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
