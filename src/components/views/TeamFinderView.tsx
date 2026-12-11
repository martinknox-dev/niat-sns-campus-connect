'use client';

import React from 'react';
import { Compass, Search, Users, Plus, Trash2, Layers } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { SortDropdown } from '@/components/ui/sort-dropdown';
import { FacetSelect } from '@/components/shared/FacetSelect';
import { ReportIssueDialog } from '@/components/modals/ReportIssueDialog';
import { ConfirmDeleteDialog } from '@/components/modals/ConfirmDeleteDialog';
import { useTrackPageBusy } from '@/hooks/useTrackPageBusy';
import {
  TEAM_SORT_OPTIONS,
  type TeamSortOption,
  type TeamMember,
  type TeamPost,
  type JoinRequest,
  type PostMessage,
  type ProfileSummary,
} from '@/features/team-finder/types';
import {
  useTeamFinder,
  clearTeamMemoryCache,
} from '@/features/team-finder/hooks/useTeamFinder';
import { SquadCard } from '@/features/team-finder/components/SquadCard';
import { SquadDiscussionView } from '@/features/team-finder/components/SquadDiscussionView';
import { SquadFormDialog } from '@/features/team-finder/components/SquadFormDialog';
import {
  ManageRequestsDialog,
  DeveloperDeleteMessageDialog,
  SquadMembersDialog,
} from '@/features/team-finder/components/SquadModals';

export type {
  TeamSortOption,
  TeamMember,
  TeamPost,
  JoinRequest,
  PostMessage,
  ProfileSummary,
};
export { clearTeamMemoryCache };

export function TeamFinderView() {
  const {
    user,
    isDeveloper,
    isFaculty,
    isAdminModerator,
    posts,
    filteredPosts,
    postViewStats,
    recordPostView,
    joinRequests,
    postMessages,
    activeDiscussionPost,
    highlightedMessageId,
    discussionMessageInput,
    setDiscussionMessageInput,
    isSendingDiscussionMessage,
    messagesEndRef,
    editingMessageId,
    editingMessageText,
    setEditingMessageText,
    isSavingMessageEdit,
    developerDeleteMsg,
    isDevDeleteModalOpen,
    setIsDevDeleteModalOpen,
    setDeveloperDeleteMsg,
    isLoading,
    searchTerm,
    setSearchTerm,
    sortOption,
    setSortOption,
    eventFilter,
    setEventFilter,
    eventOptions,
    availabilityFilter,
    setAvailabilityFilter,
    availabilityOptions,
    skillFilter,
    setSkillFilter,
    skillOptions,
    authorSectionFilter,
    setAuthorSectionFilter,
    authorSectionOptions,
    isCreateOpen,
    setIsCreateOpen,
    isEditOpen,
    setIsEditOpen,
    deletingPost,
    setDeletingPost,
    isDeleteOpen,
    setIsDeleteOpen,
    isDeleteAllOpen,
    setIsDeleteAllOpen,
    managingPost,
    setManagingPost,
    isManageRequestsOpen,
    setIsManageRequestsOpen,
    reportingTarget,
    setReportingTarget,
    modalLoading,
    modalError,
    viewingMembersPost,
    setViewingMembersPost,
    formProjectName,
    setFormProjectName,
    formEvent,
    setFormEvent,
    formSourceType,
    formSourceId,
    clearFormSource,
    formDescription,
    setFormDescription,
    formSkills,
    customSkillInput,
    setCustomSkillInput,
    formAuthorRole,
    setFormAuthorRole,
    formHasExistingMembers,
    setFormHasExistingMembers,
    formCurrentMembersCount,
    setFormCurrentMembersCount,
    formSelectedMembers,
    memberSearchQuery,
    setMemberSearchQuery,
    formSlotsCapacity,
    setFormSlotsCapacity,
    filteredCandidateProfiles,
    getSenderMeta,
    handleOpenDiscussion,
    handleCloseDiscussion,
    handleSendDiscussionMessage,
    handleStartEditMessage,
    handleCancelEditMessage,
    handleSaveMessageEdit,
    handleDeleteMessage,
    handleDeveloperAnonymousDelete,
    handleDeveloperPublicDelete,
    handleRequestJoin,
    handleAcceptRequest,
    handleRejectRequest,
    handleAcceptInvitation,
    handleDeclineInvitation,
    handleLeaveSquad,
    handleAddSkill,
    handleRemoveSkill,
    toggleSelectMember,
    handleOpenCreate,
    handleOpenEdit,
    handleSaveCreate,
    handleSaveEdit,
    handleConfirmDelete,
    handleConfirmDeleteAll,
  } = useTeamFinder();

  useTrackPageBusy(isLoading);

  const canModifyPost = (post: TeamPost) =>
    Boolean(user && (user.id === post.author_id || isAdminModerator));

  return (
    <div className="space-y-6">
      {activeDiscussionPost ? (
        <SquadDiscussionView
          post={activeDiscussionPost}
          viewStat={postViewStats[activeDiscussionPost.id]}
          onRecordView={recordPostView}
          requests={joinRequests[activeDiscussionPost.id] || []}
          messages={postMessages[activeDiscussionPost.id] || []}
          currentUserId={user?.id}
          isDeveloper={isDeveloper}
          isFaculty={isFaculty}
          canModifyPost={canModifyPost(activeDiscussionPost)}
          highlightedMessageId={highlightedMessageId}
          discussionMessageInput={discussionMessageInput}
          onDiscussionMessageInputChange={setDiscussionMessageInput}
          isSendingDiscussionMessage={isSendingDiscussionMessage}
          messagesEndRef={messagesEndRef}
          editingMessageId={editingMessageId}
          editingMessageText={editingMessageText}
          onEditingMessageTextChange={setEditingMessageText}
          isSavingMessageEdit={isSavingMessageEdit}
          getSenderMeta={getSenderMeta}
          onCloseDiscussion={handleCloseDiscussion}
          onSendMessage={handleSendDiscussionMessage}
          onStartEditMessage={handleStartEditMessage}
          onCancelEditMessage={handleCancelEditMessage}
          onSaveMessageEdit={handleSaveMessageEdit}
          onDeleteMessage={handleDeleteMessage}
          onRequestJoin={handleRequestJoin}
          onAcceptInvitation={handleAcceptInvitation}
          onDeclineInvitation={handleDeclineInvitation}
          onLeaveSquad={handleLeaveSquad}
          onAcceptRequest={handleAcceptRequest}
          onRejectRequest={handleRejectRequest}
          onManageRequests={(p) => {
            setManagingPost(p);
            setIsManageRequestsOpen(true);
          }}
          onViewMembers={setViewingMembersPost}
          onEditPost={handleOpenEdit}
          onDeletePost={(p) => {
            setDeletingPost(p);
            setIsDeleteOpen(true);
          }}
          onReportTarget={setReportingTarget}
        />
      ) : (
        <>
          {/* Header Banner */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2.5">
                <div className="h-10 w-10 rounded-2xl bg-primary/15 text-primary flex items-center justify-center shrink-0">
                  <Compass className="h-5 w-5" />
                </div>
                <div>
                  <h1 className="text-2xl font-extrabold tracking-tight text-on-surface">
                    Team Finder & Squads
                  </h1>
                  <p className="text-xs sm:text-sm text-on-surface-variant">
                    Find teammates for hackathons, events, and projects.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              {isDeveloper && posts.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => setIsDeleteAllOpen(true)}
                  className="h-9 w-9 rounded-xl text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-800 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 shrink-0"
                  title="Delete all squad listings"
                  aria-label="Delete all squad listings"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
              <Button
                type="button"
                onClick={handleOpenCreate}
                className="rounded-xl gap-1.5 font-bold shadow-xs"
              >
                <Plus className="h-4 w-4" />
                Create Team
              </Button>
            </div>
          </div>

          {/* Search, Facet Filters & Sort Controls */}
          <div className="space-y-2.5">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <div className="relative flex-1">
                <Search className="h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-on-surface-variant" />
                <Input
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search squads by project, event, skills, or organizer..."
                  className="pl-10 rounded-xl bg-surface-container-lowest border-outline-variant/60"
                />
              </div>

              <SortDropdown
                options={TEAM_SORT_OPTIONS}
                value={sortOption}
                onChange={setSortOption}
              />
            </div>

            {(eventOptions.length > 1 ||
              availabilityOptions.length > 1 ||
              skillOptions.length > 1 ||
              authorSectionOptions.length > 1) && (
              <div className="flex flex-wrap items-center gap-2">
                <FacetSelect
                  label="Target"
                  value={eventFilter}
                  onChange={setEventFilter}
                  options={eventOptions}
                  allLabel="All Events / Topics"
                />
                <FacetSelect
                  label="Availability"
                  value={availabilityFilter}
                  onChange={setAvailabilityFilter}
                  options={availabilityOptions}
                  allLabel="All Squads"
                />
                <FacetSelect
                  label="Skill Needed"
                  value={skillFilter}
                  onChange={setSkillFilter}
                  options={skillOptions}
                  allLabel="All Skills"
                />
                <FacetSelect
                  label="Organizer Section"
                  value={authorSectionFilter}
                  onChange={setAuthorSectionFilter}
                  options={authorSectionOptions}
                  allLabel="All Sections"
                />
              </div>
            )}
          </div>

          {/* Squad Listings Grid */}
          {isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="h-64 rounded-2xl bg-surface-container animate-pulse border border-outline-variant/40"
                />
              ))}
            </div>
          ) : filteredPosts.length === 0 ? (
            <div className="rounded-2xl bg-surface-container-lowest border border-outline-variant/60 p-12 text-center space-y-3">
              <div className="h-12 w-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto">
                {searchTerm ? <Layers className="h-6 w-6" /> : <Users className="h-6 w-6" />}
              </div>
              <h3 className="text-base font-bold text-on-surface">
                {searchTerm ? 'No matching squads found' : 'No active squad listings yet'}
              </h3>
              <p className="text-xs sm:text-sm text-on-surface-variant max-w-md mx-auto">
                {searchTerm
                  ? 'Try adjusting your search query or clearing filters.'
                  : 'Kick off a project or hackathon team so peers with complementary skills can join.'}
              </p>
              {!searchTerm && (
                <Button type="button" onClick={handleOpenCreate} className="rounded-xl gap-1.5 mt-2">
                  <Plus className="h-4 w-4" />
                  Launch First Squad
                </Button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredPosts.map((post) => (
                <SquadCard
                  key={post.id}
                  post={post}
                  viewStat={postViewStats[post.id]}
                  onRecordView={recordPostView}
                  requests={joinRequests[post.id] || []}
                  messages={postMessages[post.id] || []}
                  currentUserId={user?.id}
                  canModify={canModifyPost(post)}
                  canManageRequests={isDeveloper || post.author_id === user?.id}
                  onOpenDiscussion={handleOpenDiscussion}
                  onViewMembers={setViewingMembersPost}
                  onRequestJoin={handleRequestJoin}
                  onAcceptInvitation={handleAcceptInvitation}
                  onManageRequests={(p) => {
                    setManagingPost(p);
                    setIsManageRequestsOpen(true);
                  }}
                  onEditPost={handleOpenEdit}
                  onDeletePost={(p) => {
                    setDeletingPost(p);
                    setIsDeleteOpen(true);
                  }}
                  onReportPost={setReportingTarget}
                />
              ))}
            </div>
          )}
        </>
      )}

      {/* Shared Create / Edit Squad Modal */}
      <SquadFormDialog
        mode={isEditOpen ? 'edit' : 'create'}
        open={isCreateOpen || isEditOpen}
        onOpenChange={(open) => {
          if (!open) {
            setIsCreateOpen(false);
            setIsEditOpen(false);
          }
        }}
        onSubmit={isEditOpen ? handleSaveEdit : handleSaveCreate}
        modalLoading={modalLoading}
        modalError={modalError}
        formProjectName={formProjectName}
        onFormProjectNameChange={setFormProjectName}
        formEvent={formEvent}
        onFormEventChange={setFormEvent}
        formSourceType={formSourceType}
        formSourceId={formSourceId}
        onClearFormSource={clearFormSource}
        formDescription={formDescription}
        onFormDescriptionChange={setFormDescription}
        formSkills={formSkills}
        onAddSkill={handleAddSkill}
        onRemoveSkill={handleRemoveSkill}
        customSkillInput={customSkillInput}
        onCustomSkillInputChange={setCustomSkillInput}
        formAuthorRole={formAuthorRole}
        onFormAuthorRoleChange={setFormAuthorRole}
        formSlotsCapacity={formSlotsCapacity}
        onFormSlotsCapacityChange={setFormSlotsCapacity}
        formHasExistingMembers={formHasExistingMembers}
        onFormHasExistingMembersChange={setFormHasExistingMembers}
        formCurrentMembersCount={formCurrentMembersCount}
        onFormCurrentMembersCountChange={setFormCurrentMembersCount}
        formSelectedMembers={formSelectedMembers}
        onToggleSelectMember={toggleSelectMember}
        memberSearchQuery={memberSearchQuery}
        onMemberSearchQueryChange={setMemberSearchQuery}
        filteredCandidateProfiles={filteredCandidateProfiles}
      />

      {/* Manage Join Requests Dialog */}
      <ManageRequestsDialog
        open={isManageRequestsOpen}
        onOpenChange={setIsManageRequestsOpen}
        post={managingPost}
        requests={managingPost ? joinRequests[managingPost.id] || [] : []}
        onAcceptRequest={handleAcceptRequest}
        onRejectRequest={handleRejectRequest}
      />

      {/* Developer Delete Message Choice Dialog */}
      <DeveloperDeleteMessageDialog
        open={isDevDeleteModalOpen}
        onOpenChange={(open) => {
          setIsDevDeleteModalOpen(open);
          if (!open) setDeveloperDeleteMsg(null);
        }}
        message={developerDeleteMsg}
        onAnonymousDelete={handleDeveloperAnonymousDelete}
        onPublicDelete={handleDeveloperPublicDelete}
      />

      {/* Squad Roster Dialog */}
      <SquadMembersDialog
        post={viewingMembersPost}
        onClose={() => setViewingMembersPost(null)}
      />

      {/* Single Squad Delete Confirmation */}
      <ConfirmDeleteDialog
        isOpen={isDeleteOpen}
        onClose={() => {
          setIsDeleteOpen(false);
          setDeletingPost(null);
        }}
        onConfirm={handleConfirmDelete}
        title="Delete Squad Listing"
        description={
          deletingPost
            ? `Are you sure you want to permanently remove "${deletingPost.project_name}" and its join requests & discussion messages?`
            : undefined
        }
        confirmLabel="Delete Squad"
        isLoading={modalLoading}
      />

      {/* Bulk Delete All Squads Confirmation (Developer Only) */}
      <ConfirmDeleteDialog
        isOpen={isDeleteAllOpen}
        onClose={() => setIsDeleteAllOpen(false)}
        onConfirm={handleConfirmDeleteAll}
        title="Delete All Squad Listings"
        description={`This will permanently delete all ${posts.length} squad posts across Team Finder.`}
        confirmLabel="Delete All Squads"
        isLoading={modalLoading}
      />

      {/* Report Issue Dialog */}
      {reportingTarget && (
        <ReportIssueDialog
          open={Boolean(reportingTarget)}
          onOpenChange={(open) => {
            if (!open) setReportingTarget(null);
          }}
          targetType={reportingTarget.type}
          targetId={reportingTarget.id}
          targetTitle={reportingTarget.title}
          targetIssuer={reportingTarget.issuer}
        />
      )}
    </div>
  );
}
