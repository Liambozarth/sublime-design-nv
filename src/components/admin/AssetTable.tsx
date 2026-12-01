"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { ImageIcon, Link2, Pencil, Plus, Trash2, Video, X } from "lucide-react";
import { ADMIN_AREA_CHOICES } from "@/content/areas";
import ServiceMetadataFields from "@/components/admin/ServiceMetadataFields";
import { CONTEXT_TAGS, SERVICE_TAGS } from "@/lib/serviceTags";
import { sanitizeServiceAssetMetadata } from "@/lib/serviceAssetMetadata";
import PostToGBPButton from "@/components/admin/PostToGBPButton";
import { generateGBPCaption } from "@/lib/generateSocialCaption";
import ColorTagModal from "@/components/admin/ColorTagModal";
import type { PhotoLightboxItem } from "@/components/photo/PhotoLightbox";

const PhotoLightbox = dynamic(() => import("@/components/photo/PhotoLightbox"), {
  ssr: false,
});

type AdminAsset = {
  id: string;
  slug: string | null;
  kind: "IMAGE" | "VIDEO";
  publicId: string | null;
  imageUrl: string | null;
  thumbnailUrl: string | null;
  secureUrl: string | null;
  resourceType: "image" | "video";
  format: string | null;
  title: string | null;
  description: string | null;
  location: string | null;
  primaryServiceSlug: string | null;
  primaryServiceLabel: string | null;
  serviceMetadata: Record<string, unknown> | null;
  published: boolean;
  galleryFeature: boolean;
  isHero: boolean;
  createdAt: string;
  uploadBatchId?: string | null;
  projectId: string | null;
  projectSlug: string | null;
  renderable: boolean;
  diagnosis: string;
  tags: Array<{ slug: string; title: string; tagType: "SERVICE" | "CONTEXT" }>;
  serviceTags: Array<{ slug: string; title: string; tagType: "SERVICE" | "CONTEXT" }>;
  contextTags: Array<{ slug: string; title: string; tagType: "SERVICE" | "CONTEXT" }>;
  contextSlugs: string[];
  // Sprint 21.5
  categoryHeroSlug?: string | null;
};

type AdminProject = {
  id: string;
  title: string;
  slug: string;
  published: boolean;
  featured: boolean;
  spotlightRank: number | null;
  serviceSlug: string | null;
  areaSlug: string | null;
  location: string | null;
  description: string | null;
  coverAssetId: string | null;
  assets: Array<{ id: string; position: number }>;
};

type AssetsResponse = {
  assets: AdminAsset[];
};

type ProjectsResponse = {
  ok: boolean;
  projects: AdminProject[];
  projectOptions: Array<{
    id: string;
    slug: string;
    title: string;
    published: boolean;
    assetCount: number;
  }>;
};

type Filter = "all" | "published" | "unpublished" | "orphans";

type EditFormState = {
  id: string;
  title: string;
  description: string;
  location: string;
  primaryServiceSlug: string;
  secondaryServiceSlugs: string[];
  contextSlugs: string[];
  serviceMetadata: Record<string, unknown>;
  published: boolean;
};

type ProjectFormState = {
  title: string;
  slug: string;
  serviceSlug: string;
  areaSlug: string;
  location: string;
  description: string;
  published: boolean;
  featured: boolean;
  spotlightRank: string;
  coverAssetId: string;
  assetIds: string[];
};

type AssetTableProps = {
  title?: string;
  description?: string;
  defaultFilter?: Filter;
  availableFilters?: Filter[];
};

const EMPTY_PROJECT_FORM: ProjectFormState = {
  title: "",
  slug: "",
  serviceSlug: "",
  areaSlug: "",
  location: "",
  description: "",
  published: false,
  featured: false,
  spotlightRank: "",
  coverAssetId: "",
  assetIds: [],
};

function getAdminPhotoPreviewSrc(asset: Pick<AdminAsset, "imageUrl" | "thumbnailUrl" | "secureUrl">) {
  return asset.thumbnailUrl || asset.imageUrl || asset.secureUrl || "";
}

function toEditForm(asset: AdminAsset): EditFormState {
  const primaryServiceSlug = asset.primaryServiceSlug ?? asset.serviceTags[0]?.slug ?? "";

  return {
    id: asset.id,
    title: asset.title ?? "",
    description: asset.description ?? "",
    location: asset.location ?? "",
    primaryServiceSlug,
    secondaryServiceSlugs: asset.serviceTags
      .map((tag) => tag.slug)
      .filter((slug) => slug !== primaryServiceSlug),
    contextSlugs: asset.contextSlugs,
    serviceMetadata: asset.serviceMetadata ?? {},
    published: asset.published,
  };
}

function toProjectForm(assets: AdminAsset[]): ProjectFormState {
  const lead = assets[0];
  const title = lead?.title ?? "";
  return {
    ...EMPTY_PROJECT_FORM,
    title,
    slug: title
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, ""),
    serviceSlug: lead?.primaryServiceSlug ?? "",
    location: lead?.location ?? "",
    coverAssetId: lead?.id ?? "",
    assetIds: assets.map((asset) => asset.id),
  };
}

export default function AssetTable({
  title = "Photos",
  description = "Service pages use published photos directly. Projects, gallery views, and homepage spotlight use photos that are grouped into a project.",
  defaultFilter = "all",
  availableFilters = ["all", "published", "unpublished", "orphans"],
}: AssetTableProps) {
  const [assets, setAssets] = useState<AdminAsset[]>([]);
  const [projects, setProjects] = useState<AdminProject[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>(defaultFilter);
  const [editingAssetId, setEditingAssetId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<EditFormState | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [deletingAssetId, setDeletingAssetId] = useState<string | null>(null);
  const [settingHeroId, setSettingHeroId] = useState<string | null>(null);
  const [colorModalAsset, setColorModalAsset] = useState<AdminAsset | null>(null);
  const [selectedAssetIds, setSelectedAssetIds] = useState<string[]>([]);
  const [createProjectForm, setCreateProjectForm] = useState<ProjectFormState | null>(null);
  const [linkProjectId, setLinkProjectId] = useState("");
  const [isProjectSaving, setIsProjectSaving] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [serviceFilter, setServiceFilter] = useState<string | null>(null);
  const [areaFilter, setAreaFilter] = useState<string | null>(null);
  const [kindFilter, setKindFilter] = useState<"all" | "IMAGE" | "VIDEO">("all");

  const loadAssets = useCallback(async () => {
    setError(null);
    setIsLoading(true);
    try {
      const [assetsResponse, projectsResponse] = await Promise.all([
        fetch("/api/admin/assets", { cache: "no-store" }),
        fetch("/api/admin/projects", { cache: "no-store" }),
      ]);

      const assetsBody = (await assetsResponse.json()) as AssetsResponse & { error?: string };
      if (!assetsResponse.ok) {
        throw new Error(assetsBody.error || "Failed to load photos.");
      }

      const projectsBody = (await projectsResponse.json().catch(() => ({}))) as ProjectsResponse & {
        error?: string;
      };
      if (!projectsResponse.ok || !projectsBody.ok) {
        throw new Error(projectsBody.error || "Failed to load project options.");
      }

      setAssets(assetsBody.assets);
      setProjects(projectsBody.projects);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unknown error.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAssets();
  }, [loadAssets]);

  useEffect(() => {
    function onRefresh() {
      void loadAssets();
    }

    function onCreated(event: Event) {
      const detail = (event as CustomEvent<{ assetIds?: string[] }>).detail;
      const assetIds = detail?.assetIds ?? [];
      if (assetIds.length) {
        setSelectedAssetIds(assetIds);
        setFilter("orphans");
      }
      void loadAssets();
    }

    window.addEventListener("admin-assets-refresh", onRefresh);
    window.addEventListener("admin-projects-refresh", onRefresh);
    window.addEventListener("admin-assets-created", onCreated as EventListener);
    return () => {
      window.removeEventListener("admin-assets-refresh", onRefresh);
      window.removeEventListener("admin-projects-refresh", onRefresh);
      window.removeEventListener("admin-assets-created", onCreated as EventListener);
    };
  }, [loadAssets]);

  const filteredAssets = useMemo(() => {
    // Start from the publish-state filter (existing behavior)
    let base = assets;
    if (filter === "published") base = assets.filter((asset) => asset.published);
    else if (filter === "unpublished") base = assets.filter((asset) => !asset.published);
    else if (filter === "orphans") base = assets.filter((asset) => !asset.projectId);

    // Kind (image vs video)
    if (kindFilter !== "all") {
      base = base.filter((asset) => asset.kind === kindFilter);
    }

    // Service chip
    if (serviceFilter) {
      base = base.filter(
        (asset) =>
          asset.primaryServiceSlug === serviceFilter ||
          asset.serviceTags.some((t) => t.slug === serviceFilter),
      );
    }

    // Area chip (matches location label case-insensitively — simple is fine at scale)
    if (areaFilter) {
      const needle = areaFilter.toLowerCase();
      base = base.filter((asset) =>
        (asset.location ?? "").toLowerCase().includes(needle),
      );
    }

    // Free-text search: title / description / location / service label / tag titles
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      base = base.filter((asset) => {
        const haystack = [
          asset.title ?? "",
          asset.description ?? "",
          asset.location ?? "",
          asset.primaryServiceLabel ?? "",
          asset.primaryServiceSlug ?? "",
          ...asset.serviceTags.map((t) => t.title),
          ...asset.contextTags.map((t) => t.title),
        ]
          .join(" ")
          .toLowerCase();
        return haystack.includes(q);
      });
    }

    return base;
  }, [assets, filter, kindFilter, serviceFilter, areaFilter, searchQuery]);

  // Build chip option lists from the current asset pool so admins only see
  // chips that will actually return results.
  const availableServices = useMemo(() => {
    const seen = new Map<string, string>();
    for (const asset of assets) {
      if (asset.primaryServiceSlug && asset.primaryServiceLabel) {
        seen.set(asset.primaryServiceSlug, asset.primaryServiceLabel);
      }
      for (const tag of asset.serviceTags) {
        if (!seen.has(tag.slug)) seen.set(tag.slug, tag.title);
      }
    }
    return Array.from(seen.entries())
      .map(([slug, label]) => ({ slug, label }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [assets]);

  const availableAreas = useMemo(() => {
    const seen = new Set<string>();
    for (const asset of assets) {
      if (asset.location) seen.add(asset.location);
    }
    return Array.from(seen).sort();
  }, [assets]);

  // Build lightbox items from the current filtered view. Clicking a thumbnail
  // opens the lightbox over the same set the admin is currently seeing, so
  // swipe-next makes sense inside the current filter.
  const lightboxItems: PhotoLightboxItem[] = useMemo(
    () =>
      filteredAssets.map((asset) => ({
        id: asset.id,
        publicId: asset.publicId ?? asset.id,
        kind: asset.kind,
        secureUrl: asset.secureUrl ?? asset.imageUrl ?? "",
        width: null,
        height: null,
        alt: asset.title,
        title: asset.title,
        description: asset.description,
        descriptionShort: null,
        service: asset.primaryServiceLabel ?? asset.primaryServiceSlug ?? null,
        area: asset.location ?? null,
      })),
    [filteredAssets],
  );

  const selectedAssets = useMemo(
    () => filteredAssets.filter((asset) => selectedAssetIds.includes(asset.id)),
    [filteredAssets, selectedAssetIds],
  );

  async function toggleGalleryFeature(id: string, nextValue: boolean) {
    const response = await fetch(`/api/admin/assets/${id}/gallery`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ galleryFeature: nextValue }),
    });

    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { error?: string };
      throw new Error(body.error || "Failed to update gallery feature status.");
    }

    setAssets((current) =>
      current.map((asset) =>
        asset.id === id ? { ...asset, galleryFeature: nextValue } : asset,
      ),
    );
  }

  async function togglePublished(id: string, nextPublished: boolean) {
    const response = await fetch(`/api/admin/assets/${id}/publish`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ published: nextPublished }),
    });

    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { error?: string };
      throw new Error(body.error || "Failed to update published status.");
    }

    setAssets((current) =>
      current.map((asset) =>
        asset.id === id ? { ...asset, published: nextPublished } : asset,
      ),
    );
  }

  function startEditing(asset: AdminAsset) {
    setEditingAssetId(asset.id);
    setEditForm(toEditForm(asset));
    setError(null);
  }

  function closeEditor() {
    setEditingAssetId(null);
    setEditForm(null);
    setIsSaving(false);
  }

  function updateEditForm<K extends keyof EditFormState>(key: K, value: EditFormState[K]) {
    setEditForm((current) => (current ? { ...current, [key]: value } : current));
  }

  function updateMetadataField(key: string, value: string | number | boolean) {
    setEditForm((current) =>
      current
        ? {
            ...current,
            serviceMetadata: {
              ...current.serviceMetadata,
              [key]: value,
            },
          }
        : current,
    );
  }

  function changePrimaryService(nextSlug: string) {
    setEditForm((current) => {
      if (!current) return current;

      const nextMetadata = sanitizeServiceAssetMetadata(nextSlug, current.serviceMetadata);
      const secondaryServiceSlugs = current.secondaryServiceSlugs.filter(
        (slug) => slug !== nextSlug,
      );

      return {
        ...current,
        primaryServiceSlug: nextSlug,
        secondaryServiceSlugs,
        serviceMetadata: nextMetadata,
      };
    });
  }

  function toggleSecondaryService(slug: string) {
    setEditForm((current) => {
      if (!current) return current;

      return {
        ...current,
        secondaryServiceSlugs: current.secondaryServiceSlugs.includes(slug)
          ? current.secondaryServiceSlugs.filter((item) => item !== slug)
          : [...current.secondaryServiceSlugs, slug],
      };
    });
  }

  function toggleContext(slug: string) {
    setEditForm((current) => {
      if (!current) return current;

      return {
        ...current,
        contextSlugs: current.contextSlugs.includes(slug)
          ? current.contextSlugs.filter((item) => item !== slug)
          : [...current.contextSlugs, slug],
      };
    });
  }

  async function saveChanges() {
    if (!editForm) return;

    setIsSaving(true);
    setError(null);

    const response = await fetch(`/api/admin/assets/${editForm.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: editForm.title.trim(),
        description: editForm.description.trim() || undefined,
        location: editForm.location.trim() || undefined,
        primaryServiceSlug: editForm.primaryServiceSlug,
        tagSlugs: [editForm.primaryServiceSlug, ...editForm.secondaryServiceSlugs],
        contextSlugs: editForm.contextSlugs,
        serviceMetadata: editForm.serviceMetadata,
        published: editForm.published,
      }),
    });

    setIsSaving(false);

    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { error?: string };
      setError(body.error || "Failed to save photo changes.");
      return;
    }

    await loadAssets();
    closeEditor();
  }

  async function setHeroImage(asset: AdminAsset) {
    if (!asset.publicId) return;
    setSettingHeroId(asset.id);
    try {
      const res = await fetch(`/api/admin/assets/${asset.id}/hero`, { method: "POST" });
      if (res.ok) {
        // Optimistically update isHero in local state — one hero per service slug
        setAssets((prev) =>
          prev.map((a) => ({
            ...a,
            isHero:
              a.primaryServiceSlug === asset.primaryServiceSlug
                ? a.id === asset.id
                : a.isHero,
          })),
        );
      } else {
        window.alert("Failed to set hero image. Please try again.");
      }
    } catch {
      window.alert("Failed to set hero image. Please try again.");
    } finally {
      setSettingHeroId(null);
    }
  }

  async function deleteAsset(asset: AdminAsset) {
    const confirmed = window.confirm(
      `Delete "${asset.title || "Untitled photo"}" from the portfolio database? This phase only removes the DB record and leaves the Cloudinary file in place.`,
    );
    if (!confirmed) return;

    setDeletingAssetId(asset.id);
    setError(null);

    const response = await fetch(`/api/admin/assets/${asset.id}`, {
      method: "DELETE",
    });

    setDeletingAssetId(null);

    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { error?: string };
      setError(body.error || "Failed to delete photo.");
      return;
    }

    setAssets((current) => current.filter((item) => item.id !== asset.id));
    setSelectedAssetIds((current) => current.filter((id) => id !== asset.id));
    if (editingAssetId === asset.id) {
      closeEditor();
    }
  }

  function toggleAssetSelection(id: string) {
    setSelectedAssetIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  }

  function toggleSelectVisible() {
    const visibleIds = filteredAssets.map((asset) => asset.id);
    const allSelected = visibleIds.every((id) => selectedAssetIds.includes(id));
    setSelectedAssetIds((current) =>
      allSelected
        ? current.filter((id) => !visibleIds.includes(id))
        : Array.from(new Set([...current, ...visibleIds])),
    );
  }

  function moveProjectAsset(assetId: string, direction: -1 | 1) {
    setCreateProjectForm((current) => {
      if (!current) return current;
      const currentIndex = current.assetIds.indexOf(assetId);
      const nextIndex = currentIndex + direction;
      if (currentIndex === -1 || nextIndex < 0 || nextIndex >= current.assetIds.length) {
        return current;
      }
      const assetIds = [...current.assetIds];
      const [item] = assetIds.splice(currentIndex, 1);
      assetIds.splice(nextIndex, 0, item);
      return { ...current, assetIds };
    });
  }

  async function createProjectFromSelection() {
    if (selectedAssets.length === 0) {
      setError("Select at least one photo to create a project.");
      return;
    }

    setCreateProjectForm(toProjectForm(selectedAssets));
    setError(null);
  }

  async function submitCreateProject() {
    if (!createProjectForm) return;
    if (!createProjectForm.title.trim() || createProjectForm.assetIds.length === 0) {
      setError("Project title and at least one photo are required.");
      return;
    }

    setIsProjectSaving(true);
    setError(null);

    const response = await fetch("/api/admin/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: createProjectForm.title.trim(),
        slug: createProjectForm.slug.trim() || undefined,
        serviceSlug: createProjectForm.serviceSlug || undefined,
        areaSlug: createProjectForm.areaSlug || undefined,
        location: createProjectForm.location.trim() || undefined,
        description: createProjectForm.description.trim() || undefined,
        published: createProjectForm.published,
        featured: createProjectForm.featured,
        spotlightRank: createProjectForm.spotlightRank
          ? Number(createProjectForm.spotlightRank)
          : null,
        coverAssetId:
          createProjectForm.coverAssetId || createProjectForm.assetIds[0] || undefined,
        assetIds: createProjectForm.assetIds,
      }),
    });

    setIsProjectSaving(false);

    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { error?: string };
      setError(body.error || "Failed to create project.");
      return;
    }

    setCreateProjectForm(null);
    setSelectedAssetIds([]);
    await loadAssets();
    window.dispatchEvent(new Event("admin-projects-refresh"));
  }

  async function linkSelectionToProject(projectIdOverride?: string) {
    const pid = projectIdOverride ?? linkProjectId;
    if (!pid) {
      setError("Choose a project to link the selected photos.");
      return;
    }

    const project = projects.find((item) => item.id === pid);
    if (!project) {
      setError("Project not found.");
      return;
    }

    const mergedAssetIds = Array.from(
      new Set([...project.assets.map((asset) => asset.id), ...selectedAssetIds]),
    );

    setIsProjectSaving(true);
    setError(null);

    const response = await fetch(`/api/admin/projects/${project.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: project.title,
        slug: project.slug,
        serviceSlug: project.serviceSlug || undefined,
        areaSlug: project.areaSlug || undefined,
        location: project.location || undefined,
        description: project.description || undefined,
        published: project.published,
        featured: project.featured,
        spotlightRank: project.spotlightRank,
        coverAssetId: project.coverAssetId || mergedAssetIds[0],
        assetIds: mergedAssetIds,
      }),
    });

    setIsProjectSaving(false);

    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { error?: string };
      setError(body.error || "Failed to link photos to project.");
      return;
    }

    setLinkProjectId("");
    setSelectedAssetIds([]);
    await loadAssets();
    window.dispatchEvent(new Event("admin-projects-refresh"));
  }

  const allVisibleSelected =
    filteredAssets.length > 0 &&
    filteredAssets.every((asset) => selectedAssetIds.includes(asset.id));

  const orphansOnly = availableFilters.length === 1 && availableFilters[0] === "orphans";

  return (
    <>
    <section className="rounded-lg border border-gray-warm bg-white p-6 shadow-sm">
      {!orphansOnly && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-2xl text-charcoal">{title}</h2>
            <p className="mt-2 font-ui text-sm text-gray-mid">{description}</p>
          </div>
          {availableFilters.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {availableFilters.map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setFilter(value)}
                  className={`font-ui rounded-sm border px-3 py-1 text-sm transition-colors ${
                    filter === value
                      ? "border-red bg-red text-white"
                      : "border-gray-warm text-charcoal hover:border-red hover:text-red"
                  }`}
                >
                  {value === "all"
                    ? "All"
                    : value === "published"
                      ? "Published"
                      : value === "unpublished"
                        ? "Unpublished"
                        : "Unlinked"}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Sprint 18: Search + filter chips ───────────────────────────── */}
      {!orphansOnly && (
        <div className="mt-4 space-y-3 rounded-xl border border-gray-200 bg-white p-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by title, description, service, tag, location…"
              aria-label="Search photos"
              className="flex-1 rounded-sm border border-gray-200 bg-white px-3 py-2 text-sm text-charcoal outline-none focus:border-red"
            />
            <div className="flex gap-1">
              {(["all", "IMAGE", "VIDEO"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setKindFilter(k)}
                  className={`font-ui rounded-sm border px-3 py-1 text-xs font-medium transition ${
                    kindFilter === k
                      ? "border-red bg-red text-white"
                      : "border-gray-200 text-charcoal hover:border-red hover:text-red"
                  }`}
                >
                  {k === "all" ? "All" : k === "IMAGE" ? "Photos" : "Videos"}
                </button>
              ))}
            </div>
          </div>
          {availableServices.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto">
              <span className="font-ui w-20 flex-shrink-0 text-[10px] uppercase tracking-wider text-gray-mid">
                Service
              </span>
              <div className="flex gap-1.5 pb-1">
                {availableServices.map((s) => (
                  <button
                    key={s.slug}
                    type="button"
                    onClick={() =>
                      setServiceFilter(serviceFilter === s.slug ? null : s.slug)
                    }
                    className={`font-ui flex-shrink-0 rounded-full border px-2.5 py-0.5 text-xs transition ${
                      serviceFilter === s.slug
                        ? "border-red bg-red text-white"
                        : "border-gray-200 bg-white text-charcoal hover:border-red hover:text-red"
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          )}
          {availableAreas.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto">
              <span className="font-ui w-20 flex-shrink-0 text-[10px] uppercase tracking-wider text-gray-mid">
                Area
              </span>
              <div className="flex gap-1.5 pb-1">
                {availableAreas.map((a) => (
                  <button
                    key={a}
                    type="button"
                    onClick={() => setAreaFilter(areaFilter === a ? null : a)}
                    className={`font-ui flex-shrink-0 rounded-full border px-2.5 py-0.5 text-xs transition ${
                      areaFilter === a
                        ? "border-red bg-red text-white"
                        : "border-gray-200 bg-white text-charcoal hover:border-red hover:text-red"
                    }`}
                  >
                    {a}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="flex items-center justify-between text-xs text-gray-mid">
            <span>
              Showing {filteredAssets.length} of {assets.length}
            </span>
            {(searchQuery || serviceFilter || areaFilter || kindFilter !== "all") && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setServiceFilter(null);
                  setAreaFilter(null);
                  setKindFilter("all");
                }}
                className="font-ui rounded-sm border border-gray-200 px-2.5 py-0.5 font-semibold uppercase tracking-wider text-gray-mid transition hover:border-red hover:text-red"
              >
                Clear search + filters
              </button>
            )}
          </div>
        </div>
      )}

      <div className={`${orphansOnly ? "mt-0" : "mt-4"} flex flex-wrap items-center gap-3 rounded-xl border border-gray-200 bg-cream px-4 py-3`}>
        <label className="flex cursor-pointer items-center gap-2 font-ui text-sm text-charcoal">
          <input
            type="checkbox"
            checked={allVisibleSelected}
            onChange={toggleSelectVisible}
            aria-label="Select all visible photos"
          />
          Select All
        </label>
        <span className="rounded-full border border-gray-200 bg-white px-2.5 py-0.5 font-ui text-xs text-gray-mid">
          {selectedAssetIds.length} selected
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void createProjectFromSelection()}
            disabled={selectedAssetIds.length === 0}
            className="inline-flex items-center gap-1 rounded-sm bg-red px-3 py-2 font-ui text-xs font-semibold text-white disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" />
            Create Project
          </button>
          {orphansOnly ? (
            <select
              value=""
              disabled={selectedAssetIds.length === 0}
              onChange={(event) => {
                if (event.target.value) {
                  void linkSelectionToProject(event.target.value);
                }
              }}
              className="rounded-sm border border-gray-warm bg-white px-3 py-2 font-ui text-xs text-charcoal disabled:opacity-40"
            >
              <option value="">Link to Existing ▾</option>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.title}
                </option>
              ))}
            </select>
          ) : (
            <>
              <select
                value={linkProjectId}
                onChange={(event) => setLinkProjectId(event.target.value)}
                className="rounded-sm border border-gray-warm bg-white px-3 py-2 font-ui text-xs text-charcoal"
              >
                <option value="">Link to existing project</option>
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.title}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => void linkSelectionToProject()}
                disabled={selectedAssetIds.length === 0 || !linkProjectId}
                className="inline-flex items-center gap-1 rounded-sm border border-gray-warm px-3 py-2 font-ui text-xs text-charcoal disabled:opacity-50"
              >
                <Link2 className="h-3.5 w-3.5" />
                Link Photos
              </button>
              <button
                type="button"
                onClick={() => setSelectedAssetIds([])}
                disabled={selectedAssetIds.length === 0}
                className="rounded-sm border border-gray-warm px-3 py-2 font-ui text-xs text-charcoal disabled:opacity-50"
              >
                Clear
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => void loadAssets()}
            title="Refresh"
            className="rounded-sm border border-gray-warm p-2 font-ui text-xs text-charcoal transition-colors hover:border-navy hover:text-navy"
          >
            ↺
          </button>
        </div>
      </div>

      {isLoading ? <p className="font-ui mt-4 text-sm text-gray-mid">Loading...</p> : null}
      {error ? <p className="font-ui mt-4 text-sm text-red">{error}</p> : null}

      {!isLoading && !error ? (
        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full border-collapse">
            <thead>
              <tr className="border-b border-gray-warm text-left">
                <th className="w-8 py-2 pr-3" />
                <th className="font-ui py-2 pr-3 text-xs uppercase tracking-wide text-gray-mid">
                  Preview
                </th>
                <th className="font-ui py-2 pr-3 text-xs uppercase tracking-wide text-gray-mid">
                  Photo
                </th>
                <th className="font-ui py-2 pr-3 text-xs uppercase tracking-wide text-gray-mid">
                  Type
                </th>
                <th className="font-ui py-2 pr-3 text-xs uppercase tracking-wide text-gray-mid">
                  Project
                </th>
                {!orphansOnly && (
                  <th className="font-ui py-2 pr-3 text-xs uppercase tracking-wide text-gray-mid">
                    Published
                  </th>
                )}
                <th className="font-ui py-2 pr-3 text-xs uppercase tracking-wide text-gray-mid">
                  Created
                </th>
                <th className="font-ui py-2 text-xs uppercase tracking-wide text-gray-mid">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredAssets.map((asset, idx) => (
                <tr key={asset.id} className="border-b border-gray-warm/60 align-top">
                  <td className="py-2 pr-3">
                    <input
                      type="checkbox"
                      checked={selectedAssetIds.includes(asset.id)}
                      onChange={() => toggleAssetSelection(asset.id)}
                      aria-label={`Select ${asset.title || "photo"}`}
                    />
                  </td>
                  <td className="py-2 pr-3">
                    <button
                      type="button"
                      onClick={() => setLightboxIndex(idx)}
                      aria-label={`Open ${asset.title || "photo"} full-screen`}
                      className="group cursor-zoom-in rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-red"
                    >
                      {asset.kind === "IMAGE" ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={getAdminPhotoPreviewSrc(asset)}
                          alt={asset.serviceTags[0]?.title || asset.contextTags[0]?.title || "Photo preview"}
                          className="h-16 w-16 rounded-sm bg-cream object-cover transition group-hover:brightness-110"
                        />
                      ) : (
                        <span className="relative inline-flex h-16 w-16 flex-shrink-0 items-center justify-center overflow-hidden rounded-sm bg-charcoal">
                          {asset.secureUrl ? (
                            <video
                              src={asset.secureUrl}
                              preload="metadata"
                              muted
                              className="h-full w-full object-cover"
                            />
                          ) : null}
                          <span className="absolute inset-0 flex items-center justify-center bg-black/30">
                            <Video className="h-5 w-5 text-white" />
                          </span>
                        </span>
                      )}
                    </button>
                  </td>
                  <td className="font-ui py-2 pr-3 text-sm text-charcoal">
                    <div className="inline-flex items-center gap-1">
                      {asset.kind === "IMAGE" ? (
                        <ImageIcon className="h-4 w-4 text-gray-mid" />
                      ) : (
                        <Video className="h-4 w-4 text-gray-mid" />
                      )}
                      <span>{asset.title || "Untitled photo"}</span>
                    </div>
                    <p className="mt-1 text-xs text-gray-mid">
                      {asset.location || asset.kind}
                    </p>
                    {asset.description ? (
                      <p className="mt-1 max-w-md text-xs text-gray-mid">{asset.description}</p>
                    ) : null}
                    <p className="mt-1 text-[11px] text-gray-mid">diagnosis: {asset.diagnosis}</p>
                  </td>
                  <td className="font-ui py-2 pr-3 text-sm text-charcoal">
                    <p>{asset.primaryServiceLabel || "Unassigned"}</p>
                    {asset.serviceTags.length > 0 ? (
                      <div className="mt-2 flex max-w-xs flex-wrap gap-1.5">
                        {asset.serviceTags.map((tag) => (
                          <span
                            key={`${tag.tagType}-${tag.slug}`}
                            className="rounded-full border border-red/20 bg-red/5 px-2 py-0.5 text-[10px] uppercase tracking-[0.14em] text-red"
                          >
                            {tag.title}
                          </span>
                        ))}
                      </div>
                    ) : null}
                    {asset.contextTags.length > 0 ? (
                      <div className="mt-2 flex max-w-xs flex-wrap gap-1.5">
                        {asset.contextTags.map((tag) => (
                          <span
                            key={`${tag.tagType}-${tag.slug}`}
                            className="rounded-full border border-gray-200 bg-cream px-2 py-0.5 text-[10px] uppercase tracking-[0.14em] text-charcoal"
                          >
                            {tag.title}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </td>
                  <td className="font-ui py-2 pr-3 text-sm text-charcoal">
                    {asset.projectSlug ? (
                      <p className="text-xs text-gray-mid">{asset.projectSlug}</p>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-red/20 bg-red/5 px-2.5 py-0.5 font-ui text-[10px] text-red">
                        <span className="h-1.5 w-1.5 rounded-full bg-red" />
                        No Project Assigned
                      </span>
                    )}
                  </td>
                  {!orphansOnly && (
                    <td className="py-2 pr-3">
                      <label className="font-ui inline-flex items-center gap-2 text-sm text-charcoal">
                        <input
                          type="checkbox"
                          checked={asset.published}
                          onChange={async (event) => {
                            try {
                              await togglePublished(asset.id, event.target.checked);
                            } catch (toggleError) {
                              setError(
                                toggleError instanceof Error
                                  ? toggleError.message
                                  : "Failed to update publish state.",
                              );
                            }
                          }}
                        />
                        {asset.published ? "Yes" : "No"}
                      </label>
                    </td>
                  )}
                  <td className="font-ui py-2 pr-3 text-sm text-gray-mid">
                    {new Date(asset.createdAt).toLocaleDateString()}
                  </td>
                  <td className="py-2">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        title={asset.galleryFeature ? "Remove from Gallery" : "Mark as Gallery Feature"}
                        onClick={async () => {
                          try {
                            await toggleGalleryFeature(asset.id, !asset.galleryFeature);
                          } catch (toggleError) {
                            setError(toggleError instanceof Error ? toggleError.message : "Failed to update gallery status.");
                          }
                        }}
                        className={`inline-flex items-center gap-1 rounded-sm border px-3 py-1.5 font-ui text-xs transition ${
                          asset.galleryFeature
                            ? "border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100"
                            : "border-gray-warm text-charcoal hover:border-amber-300 hover:text-amber-700"
                        }`}
                      >
                        ★ {asset.galleryFeature ? "Gallery" : "Add to Gallery"}
                      </button>
                      <button
                        type="button"
                        onClick={() => startEditing(asset)}
                        className="inline-flex items-center gap-1 rounded-sm border border-gray-warm px-3 py-1.5 font-ui text-xs text-charcoal transition hover:border-navy hover:text-navy"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setColorModalAsset(asset)}
                        title="Tag paint colors used in this photo"
                        className="inline-flex items-center gap-1 rounded-sm border border-gray-warm px-3 py-1.5 font-ui text-xs text-charcoal transition hover:border-indigo-400 hover:text-indigo-700"
                      >
                        🎨 Colors
                      </button>
                      {asset.kind === "IMAGE" && asset.publicId && (
                        <button
                          type="button"
                          onClick={() => void setHeroImage(asset)}
                          disabled={settingHeroId === asset.id}
                          title="Set as hero image for this service"
                          className={`inline-flex items-center gap-1 rounded-sm border px-3 py-1.5 font-ui text-xs transition disabled:opacity-60 ${
                            asset.isHero
                              ? "border-amber-400 bg-amber-50 text-amber-700"
                              : "border-gray-warm text-charcoal hover:border-amber-400 hover:text-amber-700"
                          }`}
                        >
                          {asset.isHero ? "★ Hero" : settingHeroId === asset.id ? "Setting..." : "☆ Set Hero"}
                        </button>
                      )}
                      {asset.kind === "IMAGE" && asset.publicId && (
                        <AssetHeroButtons
                          assetId={asset.id}
                          primaryServiceSlug={asset.primaryServiceSlug}
                          initialCategoryHeroSlug={asset.categoryHeroSlug ?? null}
                        />
                      )}
                      {asset.published && (
                        <PostToGBPButton
                          caption={generateGBPCaption({
                            title: asset.title,
                            primaryService: asset.primaryServiceLabel,
                            primaryLocation: asset.location,
                            serviceMetadata: asset.serviceMetadata,
                          })}
                          size="sm"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => void deleteAsset(asset)}
                        disabled={deletingAssetId === asset.id}
                        className="inline-flex items-center gap-1 rounded-sm border border-red/30 px-3 py-1.5 font-ui text-xs text-red transition hover:border-red disabled:opacity-60"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {deletingAssetId === asset.id ? "Deleting..." : "Delete"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filteredAssets.length === 0 ? (
            orphansOnly ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-6 text-center">
                <p className="text-2xl">✓</p>
                <p className="mt-2 font-ui text-sm font-semibold text-emerald-800">All photos have projects assigned.</p>
                <p className="mt-1 font-ui text-xs text-emerald-700">Nothing to fix here.</p>
              </div>
            ) : (
              <p className="font-ui py-4 text-sm text-gray-mid">No photos found.</p>
            )
          ) : null}
        </div>
      ) : null}

      {colorModalAsset && (
        <ColorTagModal
          assetId={colorModalAsset.id}
          assetTitle={colorModalAsset.title}
          onClose={() => setColorModalAsset(null)}
        />
      )}

      {editForm ? (
        <div className="fixed inset-0 z-[60] flex items-start justify-center bg-charcoal/55 p-4 md:p-8">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-2xl text-charcoal">Edit Photo</h3>
                <p className="mt-1 font-ui text-xs uppercase tracking-[0.18em] text-gray-mid">
                  Update metadata, service placement, and publish status
                </p>
              </div>
              <button
                type="button"
                onClick={closeEditor}
                className="rounded-full border border-gray-200 p-2 text-gray-mid transition hover:border-red hover:text-red"
                aria-label="Close editor"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-6 space-y-5">
              <label className="block">
                <span className="font-ui text-sm font-semibold text-charcoal">Title</span>
                <input
                  type="text"
                  value={editForm.title}
                  onChange={(event) => updateEditForm("title", event.target.value)}
                  className="mt-1 w-full rounded-sm border border-gray-warm bg-white px-3 py-2 text-sm text-charcoal outline-none transition focus:border-navy"
                />
              </label>

              <label className="block">
                <span className="font-ui text-sm font-semibold text-charcoal">Description</span>
                <textarea
                  value={editForm.description}
                  onChange={(event) => updateEditForm("description", event.target.value)}
                  className="mt-1 min-h-[96px] w-full rounded-sm border border-gray-warm bg-white px-3 py-2 text-sm text-charcoal outline-none transition focus:border-navy"
                />
              </label>

              <label className="block">
                <span className="font-ui text-sm font-semibold text-charcoal">Location</span>
                <input
                  type="text"
                  value={editForm.location}
                  onChange={(event) => updateEditForm("location", event.target.value)}
                  className="mt-1 w-full rounded-sm border border-gray-warm bg-white px-3 py-2 text-sm text-charcoal outline-none transition focus:border-navy"
                />
              </label>

              <fieldset>
                <legend className="font-ui text-sm font-semibold text-charcoal">
                  Primary Service
                </legend>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {SERVICE_TAGS.map((service) => (
                    <button
                      key={service.slug}
                      type="button"
                      onClick={() => changePrimaryService(service.slug)}
                      className={`font-ui rounded-sm border px-3 py-2 text-sm transition ${
                        editForm.primaryServiceSlug === service.slug
                          ? "border-red bg-red text-white"
                          : "border-gray-warm text-charcoal hover:border-red hover:text-red"
                      }`}
                    >
                      {service.label}
                    </button>
                  ))}
                </div>
              </fieldset>

              <fieldset>
                <legend className="font-ui text-sm font-semibold text-charcoal">
                  Secondary Services
                </legend>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {SERVICE_TAGS.filter((service) => service.slug !== editForm.primaryServiceSlug).map(
                    (service) => (
                      <label
                        key={service.slug}
                        className="font-ui flex items-center gap-2 rounded-sm border border-gray-warm bg-cream/40 px-3 py-2 text-sm text-charcoal"
                      >
                        <input
                          type="checkbox"
                          checked={editForm.secondaryServiceSlugs.includes(service.slug)}
                          onChange={() => toggleSecondaryService(service.slug)}
                        />
                        <span>{service.label}</span>
                      </label>
                    ),
                  )}
                </div>
              </fieldset>

              <fieldset>
                <legend className="font-ui text-sm font-semibold text-charcoal">
                  Project Context
                </legend>
                <div className="mt-3 space-y-4">
                  {(["room", "feature"] as const).map((group) => (
                    <div key={group}>
                      <p className="font-ui text-xs uppercase tracking-[0.16em] text-gray-mid">
                        {group === "room" ? "Rooms" : "Features"}
                      </p>
                      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {CONTEXT_TAGS.filter((context) => context.group === group).map((context) => (
                          <label
                            key={context.slug}
                            className="font-ui flex items-center gap-2 rounded-sm border border-gray-warm bg-cream/40 px-3 py-2 text-sm text-charcoal"
                          >
                            <input
                              type="checkbox"
                              checked={editForm.contextSlugs.includes(context.slug)}
                              onChange={() => toggleContext(context.slug)}
                            />
                            <span>{context.label}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </fieldset>

              <ServiceMetadataFields
                service={editForm.primaryServiceSlug}
                values={editForm.serviceMetadata}
                onChange={updateMetadataField}
              />

              <label className="font-ui flex items-center gap-2 text-sm text-charcoal">
                <input
                  type="checkbox"
                  checked={editForm.published}
                  onChange={(event) => updateEditForm("published", event.target.checked)}
                />
                Published
              </label>
            </div>

            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <button
                type="button"
                onClick={closeEditor}
                className="rounded-sm border border-gray-warm px-4 py-2 font-ui text-sm text-charcoal transition hover:border-gray-mid"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void saveChanges()}
                disabled={
                  isSaving ||
                  !editForm.title.trim() ||
                  !editForm.primaryServiceSlug
                }
                className="rounded-sm bg-red px-4 py-2 font-ui text-sm font-semibold text-white transition hover:bg-red-dark disabled:cursor-not-allowed disabled:opacity-70"
              >
                {isSaving ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {createProjectForm ? (
        <div className="fixed inset-0 z-[60] flex items-start justify-center bg-charcoal/55 p-4 md:p-8">
          <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-2xl text-charcoal">Create Project from Selected Photos</h3>
                <p className="mt-1 font-ui text-xs uppercase tracking-[0.18em] text-gray-mid">
                  Set the public project record, cover image, and ordered gallery
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateProjectForm(null)}
                className="rounded-full border border-gray-200 p-2 text-gray-mid transition hover:border-red hover:text-red"
                aria-label="Close create project modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-6 grid gap-5 md:grid-cols-2">
              <label className="block">
                <span className="font-ui text-sm font-semibold text-charcoal">Title</span>
                <input
                  type="text"
                  value={createProjectForm.title}
                  onChange={(event) =>
                    setCreateProjectForm((current) =>
                      current ? { ...current, title: event.target.value } : current,
                    )
                  }
                  className="mt-1 w-full rounded-sm border border-gray-warm px-3 py-2 text-sm text-charcoal outline-none focus:border-navy"
                />
              </label>
              <label className="block">
                <span className="font-ui text-sm font-semibold text-charcoal">Slug</span>
                <input
                  type="text"
                  value={createProjectForm.slug}
                  onChange={(event) =>
                    setCreateProjectForm((current) =>
                      current ? { ...current, slug: event.target.value } : current,
                    )
                  }
                  className="mt-1 w-full rounded-sm border border-gray-warm px-3 py-2 text-sm text-charcoal outline-none focus:border-navy"
                />
              </label>
              <label className="block">
                <span className="font-ui text-sm font-semibold text-charcoal">Service</span>
                <select
                  value={createProjectForm.serviceSlug}
                  onChange={(event) =>
                    setCreateProjectForm((current) =>
                      current ? { ...current, serviceSlug: event.target.value } : current,
                    )
                  }
                  className="mt-1 w-full rounded-sm border border-gray-warm bg-white px-3 py-2 text-sm text-charcoal outline-none focus:border-navy"
                >
                  <option value="">Select a service</option>
                  {SERVICE_TAGS.map((service) => (
                    <option key={service.slug} value={service.slug}>
                      {service.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="font-ui text-sm font-semibold text-charcoal">Area</span>
                <select
                  value={createProjectForm.areaSlug}
                  onChange={(event) =>
                    setCreateProjectForm((current) =>
                      current ? { ...current, areaSlug: event.target.value } : current,
                    )
                  }
                  className="mt-1 w-full rounded-sm border border-gray-warm bg-white px-3 py-2 text-sm text-charcoal outline-none focus:border-navy"
                >
                  <option value="">Select an area</option>
                  {ADMIN_AREA_CHOICES.map((area) => (
                    <option key={area.slug} value={area.slug}>
                      {area.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="font-ui text-sm font-semibold text-charcoal">Location</span>
                <input
                  type="text"
                  value={createProjectForm.location}
                  onChange={(event) =>
                    setCreateProjectForm((current) =>
                      current ? { ...current, location: event.target.value } : current,
                    )
                  }
                  className="mt-1 w-full rounded-sm border border-gray-warm px-3 py-2 text-sm text-charcoal outline-none focus:border-navy"
                />
              </label>
              <label className="block">
                <span className="font-ui text-sm font-semibold text-charcoal">Spotlight Rank</span>
                <input
                  type="number"
                  min={1}
                  value={createProjectForm.spotlightRank}
                  onChange={(event) =>
                    setCreateProjectForm((current) =>
                      current ? { ...current, spotlightRank: event.target.value } : current,
                    )
                  }
                  className="mt-1 w-full rounded-sm border border-gray-warm px-3 py-2 text-sm text-charcoal outline-none focus:border-navy"
                />
              </label>
              <label className="block md:col-span-2">
                <span className="font-ui text-sm font-semibold text-charcoal">Description</span>
                <textarea
                  value={createProjectForm.description}
                  onChange={(event) =>
                    setCreateProjectForm((current) =>
                      current ? { ...current, description: event.target.value } : current,
                    )
                  }
                  className="mt-1 min-h-[96px] w-full rounded-sm border border-gray-warm px-3 py-2 text-sm text-charcoal outline-none focus:border-navy"
                />
              </label>
              <label className="font-ui flex items-center gap-2 text-sm text-charcoal">
                <input
                  type="checkbox"
                  checked={createProjectForm.published}
                  onChange={(event) =>
                    setCreateProjectForm((current) =>
                      current ? { ...current, published: event.target.checked } : current,
                    )
                  }
                />
                Publish project immediately
              </label>
              <label className="font-ui flex items-center gap-2 text-sm text-charcoal">
                <input
                  type="checkbox"
                  checked={createProjectForm.featured}
                  onChange={(event) =>
                    setCreateProjectForm((current) =>
                      current ? { ...current, featured: event.target.checked } : current,
                    )
                  }
                />
                Feature on homepage
              </label>
            </div>

            <div className="mt-6 space-y-3">
              <p className="font-ui text-sm font-semibold text-charcoal">Photo Order</p>
              {createProjectForm.assetIds.map((assetId, index) => {
                const asset = assets.find((item) => item.id === assetId);
                if (!asset) return null;
                return (
                  <div
                    key={asset.id}
                    className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-cream p-3 md:flex-row md:items-center"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={getAdminPhotoPreviewSrc(asset)}
                      alt={asset.title || "Selected photo"}
                      className="h-20 w-20 rounded-lg bg-white object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-ui text-sm font-semibold text-charcoal">
                        {asset.title || "Untitled photo"}
                      </p>
                      <p className="mt-1 text-xs text-gray-mid">
                        {asset.location || "No location"} • position {index + 1}
                      </p>
                      <label className="mt-2 inline-flex items-center gap-2 font-ui text-xs text-charcoal">
                        <input
                          type="radio"
                          checked={createProjectForm.coverAssetId === asset.id}
                          onChange={() =>
                            setCreateProjectForm((current) =>
                              current ? { ...current, coverAssetId: asset.id } : current,
                            )
                          }
                        />
                        Use as cover
                      </label>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => moveProjectAsset(asset.id, -1)}
                        disabled={index === 0}
                        className="rounded-sm border border-gray-warm px-3 py-2 font-ui text-xs text-charcoal disabled:opacity-40"
                      >
                        Up
                      </button>
                      <button
                        type="button"
                        onClick={() => moveProjectAsset(asset.id, 1)}
                        disabled={index === createProjectForm.assetIds.length - 1}
                        className="rounded-sm border border-gray-warm px-3 py-2 font-ui text-xs text-charcoal disabled:opacity-40"
                      >
                        Down
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <button
                type="button"
                onClick={() => setCreateProjectForm(null)}
                className="rounded-sm border border-gray-warm px-4 py-2 font-ui text-sm text-charcoal"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void submitCreateProject()}
                disabled={isProjectSaving || !createProjectForm.title.trim()}
                className="rounded-sm bg-red px-4 py-2 font-ui text-sm font-semibold text-white disabled:opacity-60"
              >
                {isProjectSaving ? "Creating..." : "Create Project"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
    <PhotoLightbox
      items={lightboxItems}
      activeIndex={lightboxIndex ?? 0}
      isOpen={lightboxIndex !== null}
      onClose={() => setLightboxIndex(null)}
      onIndexChange={(index) => setLightboxIndex(index)}
    />
    </>
  );
}

// Sprint 21.5: inline Category / Project cover buttons for each asset row.
// Keeps the big "Set Hero" button (which drives service-page heroes) and
// adds two more targeted ones.
function AssetHeroButtons({
  assetId,
  primaryServiceSlug,
  initialCategoryHeroSlug,
}: {
  assetId: string;
  primaryServiceSlug: string | null;
  initialCategoryHeroSlug: string | null;
}) {
  const [busy, setBusy] = useState<null | "project" | "category">(null);
  const [isCategoryHero, setIsCategoryHero] = useState(
    Boolean(initialCategoryHeroSlug),
  );

  async function hit(kind: "project" | "category") {
    setBusy(kind);
    try {
      const res = await fetch(`/api/admin/assets/${assetId}/set-hero`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind }),
      });
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        window.alert(json.error || `HTTP ${res.status}`);
      } else if (kind === "category") {
        setIsCategoryHero(true);
      }
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void hit("project")}
        disabled={busy !== null}
        title="Set as Project cover (the lead image on the project detail page)"
        className="inline-flex items-center gap-1 rounded-sm border border-gray-warm px-3 py-1.5 font-ui text-xs text-charcoal transition hover:border-red hover:text-red disabled:opacity-60"
      >
        {busy === "project" ? "..." : "📌 Project Cover"}
      </button>
      <button
        type="button"
        onClick={() => void hit("category")}
        disabled={busy !== null || !primaryServiceSlug}
        title={
          primaryServiceSlug
            ? `Set as the hero on /categories/${primaryServiceSlug}`
            : "Set a primary service first"
        }
        className={`inline-flex items-center gap-1 rounded-sm border px-3 py-1.5 font-ui text-xs transition disabled:opacity-60 ${
          isCategoryHero
            ? "border-red bg-red/5 text-red"
            : "border-gray-warm text-charcoal hover:border-red hover:text-red"
        }`}
      >
        {busy === "category" ? "..." : isCategoryHero ? "⭐ Cat. Hero" : "⭐ Make Cat. Hero"}
      </button>
    </>
  );
}
