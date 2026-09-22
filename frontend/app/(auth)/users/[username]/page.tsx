"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Loader2, BookOpen, Inbox, Users } from "lucide-react";
import { toast } from "sonner";
import { isAllowedImageType } from "@/components/common/image-compress";
import { Navbar } from "@/components/layouts/navbar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ProfileHero } from "@/components/user/profile-hero";
import { ProfileNav } from "@/components/user/profile-nav";
import { ProfileSidebar } from "@/components/user/profile-sidebar";
import { UserBookCard } from "@/components/user/user-book-card";
import { BookmarkSection } from "@/components/user/bookmark-section";
import { ContinueReadingSection } from "@/components/user/continue-reading-section";
import { EditNavbar } from "@/components/user/edit-navbar";
import { EditProfileForm } from "@/components/user/edit-profile-form";
import { ImageCropDialog } from "@/components/common/image-crop-dialog";
import {
  getUserByUsername,
  getUserBooks,
  updateMyProfile,
  uploadAvatar,
  uploadCover,
  deleteAvatar,
  deleteCover,
  type UserProfileResponse,
} from "@/lib/api/users";
import {
  getFollowStatus,
  toggleFollow,
  getFollowers,
  getFollowing,
  QK_FOLLOW_STATUS,
} from "@/lib/api/follows";
import { useAuthStore } from "@/stores/auth-store";
import { buildUserPath } from "@/lib/router";
import { ApiError, type FollowUser } from "@/types/api";

type ProfileTab = "about" | "bookmark" | "following";

export default function UserProfilePage() {
  const params = useParams<{ username: string }>();
  const username = decodeURIComponent(params?.username ?? "");

  const currentUser = useAuthStore((s) => s.user);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const isOwnProfile = currentUser?.username === username;
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<ProfileTab>("about");

  // ── Edit mode state ──
  const [isEditing, setIsEditing] = useState(false);
  const [editDisplayName, setEditDisplayName] = useState("");
  const [editBio, setEditBio] = useState("");
  const [editLocation, setEditLocation] = useState("");
  const [editWebsite, setEditWebsite] = useState("");
  const [pendingAvatarFile, setPendingAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarDeleted, setAvatarDeleted] = useState(false);
  // ── Avatar crop dialog state ──
  const [avatarCropOpen, setAvatarCropOpen] = useState(false);
  const [rawAvatarFile, setRawAvatarFile] = useState<File | null>(null);
  const [pendingCoverFile, setPendingCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [coverDeleted, setCoverDeleted] = useState(false);
  const [saving, setSaving] = useState(false);

  // ── Fetch user profile ──
  const {
    data: user,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["user", username],
    queryFn: () => getUserByUsername(username),
    enabled: Boolean(username),
    throwOnError: false,
  });

  // ── Fetch user's books ──
  const { data: booksData, isLoading: booksLoading } = useQuery({
    queryKey: ["user-books", username],
    queryFn: () => getUserBooks(username),
    enabled: Boolean(username) && Boolean(user),
    throwOnError: false,
  });

  // ── Fetch follow status (auth + not own profile) ──
  const authorId = user?.id ?? "";
  const { data: followStatus } = useQuery({
    queryKey: QK_FOLLOW_STATUS(authorId),
    queryFn: () => getFollowStatus(authorId),
    enabled: Boolean(authorId) && isAuthenticated && !isOwnProfile,
    throwOnError: false,
  });

  // ── Follow toggle mutation ──
  const [followPending, setFollowPending] = useState(false);
  const [optimisticFollowing, setOptimisticFollowing] = useState<boolean | null>(null);

  const followMutation = useMutation({
    mutationFn: () => toggleFollow(authorId),
    onMutate: () => {
      setFollowPending(true);
      const wasFollowing = optimisticFollowing ?? followStatus?.following ?? false;
      setOptimisticFollowing(!wasFollowing);
    },
    onSuccess: (data) => {
      setOptimisticFollowing(data.following);
      queryClient.setQueryData(QK_FOLLOW_STATUS(authorId), data);
      toast.success(data.following ? "Mengikuti pengguna" : "Berhenti mengikuti");
    },
    onError: () => {
      setOptimisticFollowing(null);
      toast.error("Gagal mengubah status ikutan");
    },
    onSettled: () => setFollowPending(false),
  });

  const isFollowing = optimisticFollowing ?? followStatus?.following ?? false;

  // ── Fetch followers (for "Mengikuti" tab, own profile only) ──
  const { data: followersData, isLoading: followersLoading } = useQuery({
    queryKey: ["followers", username],
    queryFn: () => getFollowers(username),
    enabled: Boolean(username) && activeTab === "following" && isOwnProfile,
    retry: 1,
    throwOnError: false,
  });

  // ── Fetch following ──
  const { data: followingData, isLoading: followingLoading } = useQuery({
    queryKey: ["following", username],
    queryFn: () => getFollowing(username),
    enabled: Boolean(username) && activeTab === "following",
    retry: 1,
    throwOnError: false,
  });

  // ── Loading state ──
  if (isLoading) {
    return (
      <>
        <Navbar />
        <main className="flex-1 bg-zinc-50 dark:bg-zinc-950">
          <Skeleton className="h-56 w-full" />
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 -mt-12">
            <div className="flex flex-col items-center gap-3">
              <Skeleton className="h-24 w-24 sm:h-28 sm:w-28 rounded-full ring-4 ring-white dark:ring-zinc-950" />
              <Skeleton className="h-6 w-32" />
              <Skeleton className="h-4 w-24" />
            </div>
          </div>
          <Skeleton className="h-12 w-full mt-6" />
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
            <div className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-6">
              <div className="flex flex-col gap-4">
                <Skeleton className="h-32 rounded-xl" />
                <Skeleton className="h-20 rounded-xl" />
              </div>
              <div className="flex flex-col gap-4">
                <Skeleton className="h-16 rounded-xl" />
                <Skeleton className="h-28 rounded-xl" />
                <Skeleton className="h-28 rounded-xl" />
              </div>
            </div>
          </div>
        </main>
      </>
    );
  }

  // ── Error state ──
  if (isError || !user) {
    const apiError = error instanceof ApiError ? error : null;
    const notFound = apiError?.status === 404 || apiError?.code === 404;
    const title = notFound ? "Pengguna tidak ditemukan" : "Terjadi kesalahan";
    const message = notFound
      ? `Pengguna dengan username "@${username}" tidak ditemukan.`
      : apiError?.code === 0
        ? "Server tidak dapat dijangkau."
        : apiError?.message || "Terjadi kesalahan yang tidak terduga.";

    return (
      <>
        <Navbar />
        <main className="flex-1 bg-zinc-50 dark:bg-zinc-950 flex items-center justify-center">
          <div className="flex flex-col items-center justify-center text-center gap-4 py-20">
            <div className="rounded-full bg-orange-100 dark:bg-orange-500/15 p-4">
              <AlertCircle className="h-10 w-10 text-orange-500" />
            </div>
            <div className="space-y-1">
              <h1 className="text-2xl font-bold text-zinc-950 dark:text-zinc-50">
                {title}
              </h1>
              <p className="text-zinc-600 dark:text-zinc-400 max-w-md">
                {message}
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              <Loader2 className="h-4 w-4" />
              Coba lagi
            </Button>
          </div>
        </main>
      </>
    );
  }

  // ── Loaded state ──
  const books = booksData?.items ?? [];
  const displayName = user.display_name || user.username;
  const followers = followersData?.items ?? [];
  const following = followingData?.items ?? [];

  // ── Edit handlers ──
  function handleStartEdit() {
    setEditDisplayName(user.display_name || user.username);
    setEditBio(user.bio || "");
    setEditLocation(user.location || "");
    setEditWebsite(user.website || "");
    setPendingAvatarFile(null);
    setAvatarPreview(null);
    setAvatarDeleted(false);
    setPendingCoverFile(null);
    setCoverPreview(null);
    setCoverDeleted(false);
    setIsEditing(true);
  }

  function handleCancelEdit() {
    setIsEditing(false);
    setPendingAvatarFile(null);
    if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    setAvatarPreview(null);
    setAvatarDeleted(false);
    setPendingCoverFile(null);
    if (coverPreview) URL.revokeObjectURL(coverPreview);
    setCoverPreview(null);
    setCoverDeleted(false);
    setAvatarCropOpen(false);
    setRawAvatarFile(null);
  }

  function handleAvatarSelect(file: File) {
    if (!isAllowedImageType(file)) {
      toast.error("Format tidak didukung. Gunakan JPG, PNG, WebP, atau GIF.");
      return;
    }
    setRawAvatarFile(file);
    setAvatarCropOpen(true);
  }

  function handleAvatarCropComplete(result: { file: File; previewUrl: string }) {
    if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    setPendingAvatarFile(result.file);
    setAvatarPreview(result.previewUrl);
    setAvatarDeleted(false);
    setRawAvatarFile(null);
    setAvatarCropOpen(false);
  }

  function handleCoverSelect(file: File) {
    if (!isAllowedImageType(file)) {
      toast.error("Format tidak didukung. Gunakan JPG, PNG, WebP, atau GIF.");
      return;
    }
    if (coverPreview) URL.revokeObjectURL(coverPreview);
    setPendingCoverFile(file);
    setCoverPreview(URL.createObjectURL(file));
    setCoverDeleted(false);
  }

  function handleAvatarDelete() {
    if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    setPendingAvatarFile(null);
    setAvatarPreview(null);
    setAvatarDeleted(true);
  }

  function handleCoverDelete() {
    if (coverPreview) URL.revokeObjectURL(coverPreview);
    setPendingCoverFile(null);
    setCoverPreview(null);
    setCoverDeleted(true);
  }

  const hasChanges =
    editDisplayName !== (user.display_name || user.username) ||
    editBio !== (user.bio || "") ||
    editLocation !== (user.location || "") ||
    editWebsite !== (user.website || "") ||
    pendingAvatarFile !== null ||
    pendingCoverFile !== null ||
    avatarDeleted ||
    coverDeleted;

  async function handleSave() {
    setSaving(true);
    try {
      await updateMyProfile({
        display_name: editDisplayName.trim(),
        bio: editBio.trim() || null,
        location: editLocation.trim() || null,
        website: editWebsite.trim() || null,
      });
      if (pendingAvatarFile) {
        try {
          await uploadAvatar(pendingAvatarFile);
        } catch (err) {
          console.warn("[edit-profile] avatar upload failed:", err);
          toast.warning("Profil diperbarui, tapi avatar gagal diupload");
        }
      }
      if (avatarDeleted) {
        try {
          await deleteAvatar();
        } catch (err) {
          console.warn("[edit-profile] avatar delete failed:", err);
          toast.warning("Profil diperbarui, tapi avatar gagal dihapus");
        }
      }

      if (pendingCoverFile) {
        try {
          await uploadCover(pendingCoverFile);
        } catch (err) {
          console.warn("[edit-profile] cover upload failed:", err);
          toast.warning("Profil diperbarui, tapi cover gagal diupload");
        }
      }
      if (coverDeleted) {
        try {
          await deleteCover();
        } catch (err) {
          console.warn("[edit-profile] cover delete failed:", err);
          toast.warning("Profil diperbarui, tapi cover gagal dihapus");
        }
      }
      await queryClient.invalidateQueries({ queryKey: ["user", username] });
      await queryClient.invalidateQueries({ queryKey: ["user-books", username] });

      const freshUser = await getUserByUsername(username);
      useAuthStore.setState((state) => ({
        user: state.user ? { ...state.user, ...freshUser } : state.user,
      }));

      toast.success("Profil berhasil diperbarui");
      setIsEditing(false);
      if (avatarPreview) URL.revokeObjectURL(avatarPreview);
      if (coverPreview) URL.revokeObjectURL(coverPreview);
      setPendingAvatarFile(null);
      setPendingCoverFile(null);
      setAvatarPreview(null);
      setCoverPreview(null);
      setAvatarDeleted(false);
      setCoverDeleted(false);
      setAvatarCropOpen(false);
      setRawAvatarFile(null);
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.code === 0
            ? "Server tidak dapat dijangkau."
            : err.message
          : "Gagal memperbarui profil.";
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      {isEditing ? (
        <EditNavbar
          onSave={handleSave}
          onCancel={handleCancelEdit}
          saving={saving}
          hasChanges={hasChanges}
        />
      ) : (
        <Navbar />
      )}
      <main className="flex-1 bg-zinc-50 dark:bg-zinc-950">
        {/* ── Hero (cover + avatar + name) ── */}
        <ProfileHero
          user={user}
          isEditing={isEditing}
          editDisplayName={editDisplayName}
          onEditDisplayNameChange={setEditDisplayName}
          avatarPreview={avatarPreview}
          coverPreview={coverPreview}
          avatarDeleted={avatarDeleted}
          coverDeleted={coverDeleted}
          onAvatarSelect={handleAvatarSelect}
          onCoverSelect={handleCoverSelect}
          onAvatarDelete={handleAvatarDelete}
          onCoverDelete={handleCoverDelete}
        />

        {isEditing ? (
          /* ── Edit form (replaces nav + content) ── */
          <EditProfileForm
            bio={editBio}
            location={editLocation}
            website={editWebsite}
            onBioChange={setEditBio}
            onLocationChange={setEditLocation}
            onWebsiteChange={setEditWebsite}
          />
        ) : (
          <>
            {/* ── Navigation tabs ── */}
            <ProfileNav
              activeTab={activeTab}
              onTabChange={setActiveTab}
              isOwnProfile={isOwnProfile}
              isAuthenticated={isAuthenticated}
              isFollowing={isFollowing}
              followPending={followPending}
              onToggleFollow={() => followMutation.mutate()}
              onEditProfile={handleStartEdit}
            />

        {/* ── Content area ── */}
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {activeTab === "about" ? (
            /* ── About tab: sidebar + books ── */
            <>
            <div className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-6">
              <ProfileSidebar user={user} isOwnProfile={isOwnProfile} />

              <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <BookOpen className="h-5 w-5 text-orange-500" />
                    <h2 className="text-lg sm:text-xl font-bold text-zinc-950 dark:text-zinc-50">
                      Cerita oleh {displayName}
                    </h2>
                  </div>
                  <span className="text-sm text-zinc-400 dark:text-zinc-500">
                    {books.length} Cerita Terpublikasi
                  </span>
                </div>

                {booksLoading ? (
                  <div className="flex flex-col gap-4">
                    {Array.from({ length: 3 }).map((_, i) => (
                      <div
                        key={i}
                        className="flex items-start gap-4 rounded-xl border border-zinc-200 dark:border-zinc-800 p-4"
                      >
                        <Skeleton className="w-16 h-24 sm:w-20 sm:h-28 rounded-md shrink-0" />
                        <div className="flex-1 flex flex-col gap-2">
                          <Skeleton className="h-5 w-3/4" />
                          <Skeleton className="h-3 w-32" />
                          <Skeleton className="h-3 w-full" />
                          <Skeleton className="h-3 w-2/3" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : books.length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-3 py-16 text-center rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800">
                    <div className="rounded-full bg-zinc-100 dark:bg-zinc-900 p-4">
                      <Inbox className="h-8 w-8 text-zinc-400" />
                    </div>
                    <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
                      Belum ada cerita
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      {isOwnProfile
                        ? "Mulai tulis cerita pertamamu sekarang."
                        : `${displayName} belum mempublikasikan cerita.`}
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    {books.map((book, i) => (
                      <UserBookCard key={book.id} book={book} index={i} />
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* ── Continue Reading section (own profile only) ── */}
            {isOwnProfile && <ContinueReadingSection />}
            </>
          ) : activeTab === "bookmark" ? (
            /* ── Bookmark tab: folder filter + paginated bookmark list ── */
            <BookmarkSection
              isOwnProfile={isOwnProfile}
              ownerDisplayName={displayName}
            />
          ) : (
            /* ── Following tab: followers (own profile) + following ── */
            <div className="flex flex-col gap-8">
              {/* Following list */}
              <div>
                <div className="flex items-center gap-2 mb-4">
                  <Users className="h-5 w-5 text-orange-500" />
                  <h2 className="text-lg font-bold text-zinc-950 dark:text-zinc-50">
                    Mengikuti
                  </h2>
                  <span className="text-sm text-zinc-400 dark:text-zinc-500">
                    ({following.length})
                  </span>
                </div>
                {followingLoading ? (
                  <FollowListSkeleton />
                ) : following.length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-3 py-12 text-center rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800">
                    <div className="rounded-full bg-zinc-100 dark:bg-zinc-900 p-4">
                      <Inbox className="h-8 w-8 text-zinc-400" />
                    </div>
                    <p className="text-sm text-zinc-500 dark:text-zinc-400">
                      {isOwnProfile
                        ? "Kamu belum mengikuti siapapun."
                        : `${displayName} belum mengikuti siapapun.`}
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {following.map((fu) => (
                      <FollowUserCard key={fu.id} user={fu} />
                    ))}
                  </div>
                )}
              </div>

              {/* Followers list (only show on own profile) */}
              {isOwnProfile && (
                <div>
                  <div className="flex items-center gap-2 mb-4">
                    <Users className="h-5 w-5 text-orange-500" />
                    <h2 className="text-lg font-bold text-zinc-950 dark:text-zinc-50">
                      Pengikut
                    </h2>
                    <span className="text-sm text-zinc-400 dark:text-zinc-500">
                      ({followers.length})
                    </span>
                  </div>
                  {followersLoading ? (
                    <FollowListSkeleton />
                  ) : followers.length === 0 ? (
                    <div className="flex flex-col items-center justify-center gap-3 py-12 text-center rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800">
                      <div className="rounded-full bg-zinc-100 dark:bg-zinc-900 p-4">
                        <Inbox className="h-8 w-8 text-zinc-400" />
                      </div>
                      <p className="text-sm text-zinc-500 dark:text-zinc-400">
                        Belum ada pengikut.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {followers.map((fu) => (
                        <FollowUserCard key={fu.id} user={fu} />
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
          </>
        )}
      </main>

      {/* Avatar crop dialog. */}
      <ImageCropDialog
        open={avatarCropOpen}
        onOpenChange={setAvatarCropOpen}
        file={rawAvatarFile}
        onCropComplete={handleAvatarCropComplete}
        size={256}
        title="Atur Foto Profil"
        description="Geser untuk mengatur posisi dan zoom sesuai keinginanmu. Foto akan dipotong ke bentuk persegi."
      />
    </>
  );
}

// ─── Follow User Card ───────────────────────────────────────────────────
function FollowUserCard({ user }: { user: FollowUser }) {
  const displayName = user.display_name || user.username;
  const initials = displayName.slice(0, 2).toUpperCase();

  return (
    <a
      href={buildUserPath(user.username)}
      className="flex items-center gap-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3 shadow-sm hover:shadow-md hover:border-zinc-300 dark:hover:border-zinc-700 transition-all"
    >
      <Avatar className="h-10 w-10 shrink-0 bg-white dark:bg-zinc-950">
        {user.avatar_url && (
          <AvatarImage src={user.avatar_url} alt={displayName} />
        )}
        <AvatarFallback className="bg-orange-100 dark:bg-orange-500/20 text-orange-700 dark:text-orange-400 text-xs font-semibold">
          {initials}
        </AvatarFallback>
      </Avatar>
      <div className="flex-1 min-w-0 flex flex-col">
        <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
          {displayName}
        </span>
        <span className="text-xs text-zinc-400 dark:text-zinc-500 truncate">
          @{user.username}
        </span>
      </div>
    </a>
  );
}

// ─── Skeleton ───────────────────────────────────────────────────────────
function FollowListSkeleton() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {Array.from({ length: 4 }).map((_, i) => (
        <div
          key={i}
          className="flex items-center gap-3 rounded-xl border border-zinc-200 dark:border-zinc-800 p-3"
        >
          <Skeleton className="h-10 w-10 rounded-full shrink-0" />
          <div className="flex-1 flex flex-col gap-1.5">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-3 w-16" />
          </div>
        </div>
      ))}
    </div>
  );
}