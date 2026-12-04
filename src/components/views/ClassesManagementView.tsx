'use client';

import React from 'react';
import { GraduationCap, Plus, RefreshCw, Search, X } from 'lucide-react';
import { ClubManagementGridSkeleton } from '@/components/skeletons/CampusSkeletons';
import { PageHeaderCard } from '@/components/shared/PageHeaderCard';
import { FacetSelect } from '@/components/shared/FacetSelect';
import { ConfirmDeleteDialog } from '@/components/modals/ConfirmDeleteDialog';
import { SortDropdown } from '@/components/ui/sort-dropdown';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ClassCard } from '@/features/classes/components/ClassCard';
import { ClassFormDialogs } from '@/features/classes/components/ClassFormDialogs';
import { ClassRosterDialogs } from '@/features/classes/components/ClassRosterDialogs';
import { useClassesManagement } from '@/features/classes/hooks/useClassesManagement';
import { CLASS_SORT_OPTIONS, type ClassSortOption } from '@/features/classes/types';

export type { ClassSortOption };

export function ClassesManagementView() {
  const {
    isDeveloper,
    isScopedClassRep,
    canManageClassEntity,
    canAssignCR,
    classesList,
    facultyList,
    isLoading,
    searchTerm,
    setSearchTerm,
    statusFilter,
    setStatusFilter,
    selectedBatchFilter,
    setSelectedBatchFilter,
    selectedYearFilter,
    setSelectedYearFilter,
    selectedDepartmentFilter,
    setSelectedDepartmentFilter,
    selectedSectionFilter,
    setSelectedSectionFilter,
    sortOption,
    setSortOption,
    uniqueBatches,
    uniqueYears,
    uniqueDepartments,
    uniqueSections,
    uniqueStatuses,
    filteredClasses,
    fetchClasses,
    isAddOpen,
    setIsAddOpen,
    isEditOpen,
    setIsEditOpen,
    isPromoteOpen,
    setIsPromoteOpen,
    isManageCRsOpen,
    setIsManageCRsOpen,
    isDeleteOpen,
    setIsDeleteOpen,
    selectedClass,
    actionLoading,
    formDepartment,
    setFormDepartment,
    formBatchLabel,
    setFormBatchLabel,
    formSection,
    setFormSection,
    formYear,
    setFormYear,
    formSemester,
    setFormSemester,
    formStatus,
    setFormStatus,
    formAdvisorId,
    setFormAdvisorId,
    promoteYear,
    setPromoteYear,
    promoteSemester,
    setPromoteSemester,
    promoteStatus,
    setPromoteStatus,
    enrolledStudents,
    studentsLoading,
    selectedStudentId,
    setSelectedStudentId,
    crRoleTitle,
    setCrRoleTitle,
    crToDelete,
    setCrToDelete,
    isDeleteCROpen,
    setIsDeleteCROpen,
    isRosterOpen,
    setIsRosterOpen,
    selectedRosterClass,
    rosterStudents,
    rosterLoading,
    rosterSearch,
    setRosterSearch,
    filteredRoster,
    isMoveOpen,
    setIsMoveOpen,
    studentToMove,
    targetClassId,
    setTargetClassId,
    moveLoading,
    handleOpenAdd,
    handleCreateClass,
    handleOpenEdit,
    handleUpdateClass,
    handleOpenPromote,
    handlePromoteClass,
    handleOpenManageCRs,
    handleAssignCR,
    handleOpenDeleteCR,
    handleDeleteCRConfirm,
    handleOpenDeleteClass,
    handleDeleteClassConfirm,
    handleOpenRoster,
    handleOpenMoveStudent,
    handleMoveStudentConfirm,
    handleOpenAccountManagement,
  } = useClassesManagement();

  return (
    <div className="space-y-6">
      {/* 1. Header Banner */}
      <PageHeaderCard
        icon={<GraduationCap className="w-6 h-6" />}
        title={
          <span className="flex items-center gap-2 flex-wrap">
            <span>{isScopedClassRep ? 'My Class Workspace' : 'Class Management'}</span>
            <Badge
              variant="outline"
              className="font-mono text-xs border-primary/30 text-primary font-semibold"
            >
              {isScopedClassRep ? 'Class Rep Scope' : 'Cohort Engine'}
            </Badge>
          </span>
        }
        description={
          isScopedClassRep
            ? 'View classmates, cohort status, and academic details strictly for your assigned class'
            : 'Govern multi-year student cohorts, academic year progression, faculty advisors, and class representatives'
        }
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={fetchClasses}
              disabled={isLoading}
              className="rounded-xl border-outline-variant"
            >
              <RefreshCw className={`w-4 h-4 mr-1.5 ${isLoading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>

            {canManageClassEntity && (
              <Button
                onClick={handleOpenAdd}
                size="sm"
                className="bg-primary text-on-primary hover:bg-primary/90 rounded-xl shadow-xs"
              >
                <Plus className="w-4 h-4 mr-1.5" />
                Add Class
              </Button>
            )}
          </>
        }
      />

      {/* 2. Filter & Search Bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 bg-surface-container-lowest p-3 rounded-2xl border border-outline-variant/60">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-on-surface-variant/60" />
          <Input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by Class, Section, Batch, Advisor, or Class Rep..."
            className="pl-9 bg-transparent border-0 focus-visible:ring-0 text-sm"
          />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center flex-wrap gap-2 shrink-0 border-t md:border-t-0 md:border-l border-outline-variant/60 pt-2 md:pt-0 md:pl-3">
          {uniqueStatuses.length > 1 && (
            <div className="flex items-center bg-surface-container rounded-xl p-1 text-xs font-medium">
              {(['all', 'active', 'graduated'] as const).map((status) => (
                <button
                  key={status}
                  onClick={() => setStatusFilter(status)}
                  className={`px-3 py-1 rounded-lg transition-colors capitalize ${
                    statusFilter === status
                      ? 'bg-surface-container-lowest text-on-surface font-semibold shadow-xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
          )}

          <FacetSelect
            label="Batches"
            value={selectedBatchFilter}
            onChange={setSelectedBatchFilter}
            options={uniqueBatches.map((batch) => ({ value: batch, label: batch }))}
            allLabel="All Batches"
            className="w-[140px] h-8 rounded-xl text-xs bg-surface-container border-0"
          />

          <FacetSelect
            label="Years"
            value={selectedYearFilter}
            onChange={setSelectedYearFilter}
            options={uniqueYears.map((yr) => ({ value: yr, label: `Year ${yr}` }))}
            allLabel="All Years"
            className="w-[120px] h-8 rounded-xl text-xs bg-surface-container border-0"
          />

          <FacetSelect
            label="Departments"
            value={selectedDepartmentFilter}
            onChange={setSelectedDepartmentFilter}
            options={uniqueDepartments.map((dept) => ({ value: dept, label: dept }))}
            allLabel="All Departments"
            className="w-[155px] h-8 rounded-xl text-xs bg-surface-container border-0"
          />

          <FacetSelect
            label="Sections"
            value={selectedSectionFilter}
            onChange={setSelectedSectionFilter}
            options={uniqueSections.map((sec) => ({ value: sec, label: `Sec ${sec}` }))}
            allLabel="All Sections"
            className="w-[120px] h-8 rounded-xl text-xs bg-surface-container border-0"
          />

          <SortDropdown options={CLASS_SORT_OPTIONS} value={sortOption} onChange={setSortOption} />
        </div>
      </div>

      {/* 3. Class Cards Grid */}
      {isLoading ? (
        <ClubManagementGridSkeleton count={4} />
      ) : filteredClasses.length === 0 ? (
        <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/60 p-12 text-center">
          <div className="w-12 h-12 rounded-2xl bg-surface-container text-on-surface-variant flex items-center justify-center mx-auto mb-3">
            <GraduationCap className="w-6 h-6" />
          </div>
          <h3 className="font-semibold text-on-surface text-base">No classes found</h3>
          <p className="text-sm text-on-surface-variant mt-1 max-w-sm mx-auto">
            {searchTerm
              ? `No classes matching "${searchTerm}". Try adjusting your filters.`
              : 'No academic classes have been created yet. Click "Add Class" to establish your first cohort.'}
          </p>
          {canManageClassEntity && !searchTerm && (
            <Button onClick={handleOpenAdd} size="sm" className="mt-4 rounded-xl">
              <Plus className="w-4 h-4 mr-1.5" />
              Add First Class
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredClasses.map((item) => (
            <ClassCard
              key={item.id}
              item={item}
              canManageClassEntity={canManageClassEntity}
              canAssignCR={canAssignCR}
              onOpenRoster={handleOpenRoster}
              onOpenEdit={handleOpenEdit}
              onOpenManageCRs={handleOpenManageCRs}
              onOpenPromote={handleOpenPromote}
              onOpenDeleteClass={handleOpenDeleteClass}
            />
          ))}
        </div>
      )}

      <ClassFormDialogs
        isAddOpen={isAddOpen}
        onAddOpenChange={setIsAddOpen}
        isEditOpen={isEditOpen}
        onEditOpenChange={setIsEditOpen}
        isPromoteOpen={isPromoteOpen}
        onPromoteOpenChange={setIsPromoteOpen}
        selectedClass={selectedClass}
        facultyList={facultyList}
        actionLoading={actionLoading}
        formDepartment={formDepartment}
        setFormDepartment={setFormDepartment}
        formBatchLabel={formBatchLabel}
        setFormBatchLabel={setFormBatchLabel}
        formSection={formSection}
        setFormSection={setFormSection}
        formYear={formYear}
        setFormYear={setFormYear}
        formSemester={formSemester}
        setFormSemester={setFormSemester}
        formStatus={formStatus}
        setFormStatus={setFormStatus}
        formAdvisorId={formAdvisorId}
        setFormAdvisorId={setFormAdvisorId}
        promoteYear={promoteYear}
        setPromoteYear={setPromoteYear}
        promoteSemester={promoteSemester}
        setPromoteSemester={setPromoteSemester}
        promoteStatus={promoteStatus}
        setPromoteStatus={setPromoteStatus}
        onCreateClass={handleCreateClass}
        onUpdateClass={handleUpdateClass}
        onPromoteClass={handlePromoteClass}
      />

      <ClassRosterDialogs
        isManageCRsOpen={isManageCRsOpen}
        onManageCRsOpenChange={setIsManageCRsOpen}
        selectedClass={selectedClass}
        canAssignCR={canAssignCR}
        studentsLoading={studentsLoading}
        enrolledStudents={enrolledStudents}
        selectedStudentId={selectedStudentId}
        setSelectedStudentId={setSelectedStudentId}
        crRoleTitle={crRoleTitle}
        setCrRoleTitle={setCrRoleTitle}
        actionLoading={actionLoading}
        onAssignCR={handleAssignCR}
        onOpenDeleteCR={handleOpenDeleteCR}
        isRosterOpen={isRosterOpen}
        onRosterOpenChange={setIsRosterOpen}
        selectedRosterClass={selectedRosterClass}
        rosterSearch={rosterSearch}
        setRosterSearch={setRosterSearch}
        rosterLoading={rosterLoading}
        rosterStudents={rosterStudents}
        filteredRoster={filteredRoster}
        canManageClassEntity={canManageClassEntity}
        isDeveloper={isDeveloper}
        onOpenMoveStudent={handleOpenMoveStudent}
        onOpenAccountManagement={handleOpenAccountManagement}
        isMoveOpen={isMoveOpen}
        onMoveOpenChange={setIsMoveOpen}
        studentToMove={studentToMove}
        targetClassId={targetClassId}
        setTargetClassId={setTargetClassId}
        classesList={classesList}
        moveLoading={moveLoading}
        onMoveStudentConfirm={handleMoveStudentConfirm}
      />

      <ConfirmDeleteDialog
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        onConfirm={handleDeleteClassConfirm}
        title="Delete Academic Class"
        description={
          <span>
            Are you sure you want to permanently delete{' '}
            <strong className="text-on-surface">
              {selectedClass?.batch_label} Section {selectedClass?.section}
            </strong>
            ? This action cannot be undone. Classes with active students enrolled cannot be deleted.
          </span>
        }
        confirmLabel="Delete Class"
        isLoading={actionLoading}
      />

      <ConfirmDeleteDialog
        isOpen={isDeleteCROpen}
        onClose={() => {
          setIsDeleteCROpen(false);
          setCrToDelete(null);
        }}
        onConfirm={handleDeleteCRConfirm}
        title="Remove Class Representative"
        description={
          <span>
            Are you sure you want to remove{' '}
            <strong className="text-on-surface">{crToDelete?.student_name}</strong> from their{' '}
            <strong className="text-primary">{crToDelete?.role_title}</strong> role in{' '}
            {selectedClass?.batch_label} Sec {selectedClass?.section}?
          </span>
        }
        confirmLabel="Remove CR"
        isLoading={actionLoading}
      />
    </div>
  );
}
