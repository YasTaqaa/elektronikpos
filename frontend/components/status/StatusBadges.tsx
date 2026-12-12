'use client';

import React from 'react';
import { Wifi, WifiOff, RefreshCw, CheckCircle2, Clock, AlertTriangle, XCircle } from 'lucide-react';
import { SyncItemStatus } from '@/types';

export function NetworkIndicator({ isOnline }: { isOnline: boolean }) {
  if (isOnline) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 border border-emerald-200">
        <Wifi className="h-3.5 w-3.5" />
        Online
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 border border-amber-300 animate-pulse">
      <WifiOff className="h-3.5 w-3.5" />
      Mode Offline
    </span>
  );
}

export function SyncStatusBadge({ status }: { status: SyncItemStatus }) {
  switch (status) {
    case 'synced':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Synced
        </span>
      );
    case 'syncing':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-semibold text-blue-800">
          <RefreshCw className="h-3.5 w-3.5 animate-spin" />
          Syncing
        </span>
      );
    case 'pending':
    case 'retry_wait':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
          <Clock className="h-3.5 w-3.5" />
          {status === 'retry_wait' ? 'Pending (Retry)' : 'Pending'}
        </span>
      );
    case 'conflict':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-purple-100 px-2.5 py-0.5 text-xs font-semibold text-purple-800">
          <AlertTriangle className="h-3.5 w-3.5" />
          Conflict
        </span>
      );
    case 'failed':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-800">
          <XCircle className="h-3.5 w-3.5" />
          Failed
        </span>
      );
  }
}