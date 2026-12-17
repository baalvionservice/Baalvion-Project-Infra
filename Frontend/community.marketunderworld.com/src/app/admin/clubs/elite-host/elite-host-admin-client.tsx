"use client";

import React, { useState, useEffect } from "react";
import { Crown, CheckCircle, XCircle, Clock, RefreshCw, Search, Filter, Upload, Image as ImageIcon } from "lucide-react";
import { AdminSidebar } from "@/components/admin/admin-sidebar";

const ELITE_HOST_KEY = "baalvion_elite_host_applications";

interface Application {
  id: string;
  hostName?: string;
  budget: string;
  city: string;
  area: string;
  clubName?: string;
  venue?: string;
  status: string;
  dateApplied?: string;
  submittedAt?: string;
  kycStatus?: string;
  state?: string;
  isLocal?: boolean;
}

import { admin } from "@/lib/api/nightlife";

const toRow = (i: any): Application => ({
  id: i.id,
  hostName: i.hostAlias || "Member application",
  budget: `$${Number(i.budget).toLocaleString("en-US")}`,
  city: i.city,
  area: i.area || "",
  venue: i.clubName || "",
  status: i.status,
  dateApplied: i.createdAt ? new Date(i.createdAt).toLocaleString("en-IN") : "",
  state: i.state,
});

export function EliteHostAdminClient() {
  const [activeTab, setActiveTab] = useState<"applications" | "banners">("applications");
  const [applications, setApplications] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    admin.eliteHostApplications().then(res => {
      setApplications((res.items || []).map(toRow));
      setLoading(false);
    }).catch(() => {
      setApplications([]);
      setLoading(false);
    });
  }, []);

  const refresh = () => {
    setLoading(true);
    admin.eliteHostApplications().then(res => {
      setApplications((res.items || []).map(toRow));
      setLoading(false);
    }).catch(() => {
      setApplications([]);
      setLoading(false);
    });
  };

  const updateStatus = async (id: string, status: string) => {
    try {
      await admin.updateEliteHostApplication(id, status);
      setApplications(prev => prev.map(app => app.id === id ? { ...app, status } : app));
    } catch {
      alert("Failed to update status.");
    }
  };

  const handleApprove = (id: string) => updateStatus(id, "approved");
  const handleReject = (id: string) => updateStatus(id, "rejected");

  const newCount = applications.filter(a => a.status === "pending").length;

  return (
    <div className="flex h-screen bg-[#050508] text-white overflow-hidden">
      <AdminSidebar />

      <main className="flex-1 ml-72 overflow-y-auto p-10">
        <div className="flex justify-between items-start mb-10 gap-4 flex-wrap">
          <div>
            <h1 className="text-3xl font-black text-white flex items-center gap-3">
              <Crown className="w-8 h-8 text-amber-500" /> Elite Hosted Parties Admin
            </h1>
            <p className="text-gray-400 mt-2">Manage host applications, active parties, and promotional banners.</p>
            {newCount > 0 && (
              <span className="inline-flex items-center gap-1.5 mt-2 text-xs bg-amber-500/20 border border-amber-500/30 text-amber-300 px-3 py-1 rounded-full font-bold">
                📥 {newCount} new application{newCount > 1 ? "s" : ""} from public form
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={refresh}
              className="flex items-center gap-1.5 text-xs text-gray-400 hover:text-white border border-white/10 px-3 py-2 rounded-lg transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
            <div className="flex bg-white/5 rounded-xl p-1">
              <button
                onClick={() => setActiveTab("applications")}
                className={`px-6 py-2.5 rounded-lg font-bold text-sm transition-all ${
                  activeTab === "applications" ? "bg-blue-600 text-white" : "text-gray-400 hover:text-white"
                }`}
              >
                Host Applications
              </button>
            </div>
          </div>

        </div>

        {/* APPLICATIONS TAB */}
        {activeTab === "applications" && (
          <div className="animate-in fade-in duration-300">

            <div className="bg-white/5 border border-white/10 rounded-2xl overflow-hidden">
              <table className="w-full text-left text-sm">
                <thead className="bg-white/5 border-b border-white/10 text-gray-400">
                  <tr>
                    <th className="p-4 font-semibold">Host / ID</th>
                    <th className="p-4 font-semibold">Location & Venue</th>
                    <th className="p-4 font-semibold">Budget</th>
                    <th className="p-4 font-semibold">KYC</th>
                    <th className="p-4 font-semibold">Status</th>
                    <th className="p-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {applications.map((app) => (
                    <tr key={app.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="p-4">
                        <div className="font-bold text-white">{app.hostName}</div>
                        <div className="text-gray-500 text-xs">{app.id}</div>
                      </td>
                      <td className="p-4">
                        <div className="text-white font-medium">{app.venue}</div>
                        <div className="text-gray-500 text-xs">{app.area}, {app.city}</div>
                      </td>
                      <td className="p-4 font-bold text-amber-500">{app.budget}</td>
                      <td className="p-4">
                        {app.kycStatus === "verified" ? (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-green-500 bg-green-500/10 px-2 py-1 rounded-md">
                            <CheckCircle className="w-3 h-3" /> Verified
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-yellow-500 bg-yellow-500/10 px-2 py-1 rounded-md">
                            <Clock className="w-3 h-3" /> Pending
                          </span>
                        )}
                      </td>
                      <td className="p-4">
                        {app.status === "pending" && <span className="text-yellow-500 font-bold bg-yellow-500/10 px-3 py-1 rounded-full text-xs">Pending Review</span>}
                        {app.status === "approved" && <span className="text-green-500 font-bold bg-green-500/10 px-3 py-1 rounded-full text-xs">Approved & Live</span>}
                        {app.status === "rejected" && <span className="text-red-500 font-bold bg-red-500/10 px-3 py-1 rounded-full text-xs">Rejected</span>}
                      </td>
                      <td className="p-4 text-right space-x-2">
                        {app.status === "pending" && (
                          <>
                            <button onClick={() => handleApprove(app.id)} className="px-3 py-1.5 bg-green-500/20 text-green-500 hover:bg-green-500 hover:text-black rounded-lg font-bold text-xs transition-all">
                              Approve
                            </button>
                            <button onClick={() => handleReject(app.id)} className="px-3 py-1.5 bg-red-500/20 text-red-500 hover:bg-red-500 hover:text-white rounded-lg font-bold text-xs transition-all">
                              Reject
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

      </main>
    </div>
  );
}
