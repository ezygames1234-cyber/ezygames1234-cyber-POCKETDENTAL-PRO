export {};

declare global {
  interface Window {
    pocketDental?: {
      getRuntimeInfo(): Promise<{ appName: string; appVersion: string; platform: string; mode: string; persistence: string }>;
      getAuthState(): Promise<{ hasOwner: boolean; session: null | { userId: string; practiceId: string; role: string; username: string; fullName: string; clinicName: string } }>;
      bootstrapOwner(input: { username: string; fullName: string; clinicName: string; password: string }): Promise<{ userId: string; practiceId: string; role: string; username: string; fullName: string; clinicName: string }>;
      login(input: { username: string; password: string }): Promise<{ userId: string; practiceId: string; role: string; username: string; fullName: string; clinicName: string }>;
      logout(): Promise<boolean>;
      listPatients(): Promise<Array<{ id: string; patientCode: string; fullName: string; phone: string; dateOfBirth: string | null; gender: string; medicalAlerts: string[]; branchName: string | null; createdAt: string }>>;
      exportPatients(input: { passphrase: string }): Promise<{ cancelled: boolean; count?: number; fileName?: string }>;
      importPatients(input: { passphrase: string }): Promise<{ cancelled: boolean; importedCount?: number; patients?: Array<{ id: string; patientCode: string; fullName: string }> }>;
      searchPatients(input: { query?: string; branchId?: string; includeArchived?: boolean; limit?: number }): Promise<Array<{ id: string; patientCode: string; fullName: string; phone: string; dateOfBirth: string | null; gender: string; address: string | null; emergencyContact: string | null; phoneRelationLabel: string; medicalAlerts: string[]; whatsappOptOut: boolean; branchId: string | null; branchName: string | null; createdAt: string; archivedAt: string | null; archived: boolean }>>;
      updatePatient(input: { patientId: string; fullName: string; phone: string; dateOfBirth?: string; gender: string; address?: string; emergencyContact?: string; phoneRelationLabel?: string; medicalAlerts?: string[]; whatsappOptOut?: boolean; branchId: string }): Promise<{ id: string; patientCode: string; fullName: string; phone: string; dateOfBirth: string | null; gender: string; address: string | null; emergencyContact: string | null; phoneRelationLabel: string; medicalAlerts: string[]; whatsappOptOut: boolean; branchId: string; branchName: string | null }>;
      archivePatient(patientId: string): Promise<{ id: string; archived: boolean; archivedAt: string }>;
      listBranches(): Promise<Array<{ id: string; name: string }>>;
      listAppointments(filters?: { from?: string; to?: string; status?: string; branchId?: string; query?: string }): Promise<Array<{ id: string; branchId: string; startsAt: string; endsAt: string; status: string; reason: string | null; dentistUserId: string | null; patientName: string; patientPhone: string; patientCode: string; branchName: string; dentistName: string | null }>>;
      listAppointmentPatients(): Promise<Array<{ id: string; patientCode: string; fullName: string; phone: string }>>;
      listAppointmentBranches(): Promise<Array<{ id: string; name: string }>>;
      listDentists(): Promise<Array<{ userId: string; fullName: string }>>;
      createAppointment(input: { patientId: string; branchId: string; dentistUserId?: string; startsAt: string; duration: number; reason?: string; submissionKey: string }): Promise<{ id: string; idempotent: boolean }>;
      updateAppointmentStatus(input: { appointmentId: string; status: string }): Promise<{ id: string; status: string }>;
      rescheduleAppointment(input: { appointmentId: string; branchId: string; dentistUserId?: string; startsAt: string; duration: number; reason?: string }): Promise<{ id: string; startsAt: string; endsAt: string; status: string }>;
      getAppointmentHistory(appointmentId: string): Promise<Array<{ id: string; action: string; detailsJson: string; details: Record<string,unknown>; createdAt: string; actorName: string }>>;
      getPatient(patientId: string): Promise<{ id: string; patientCode: string; fullName: string; phone: string; dateOfBirth: string | null; gender: string; address: string | null; emergencyContact: string | null; medicalAlerts: string[]; branchName: string | null }>;
      listClinicalNotes(patientId: string): Promise<Array<{ id: string; subjective: string | null; objective: string | null; assessment: string | null; planText: string | null; prescriptionSummary: string | null; signed: boolean; createdAt: string; authorName: string }>>;
      addClinicalNote(input: { patientId: string; subjective?: string; objective?: string; assessment?: string; planText?: string; prescriptionSummary?: string }): Promise<{ id: string; patientId: string; signed: boolean; createdAt: string }>;
      listChartSessions(patientId: string): Promise<Array<{ id: string; examinationDate: string; title: string; status: string; createdAt: string; signedAt: string | null; createdByName: string; signedByName: string | null; findingCount: number }>>;
      createChartSession(input: { patientId: string; examinationDate: string; title: string; copyFromSessionId?: string }): Promise<{ id: string; examinationDate: string; title: string; status: string }>;
      signChartSession(input: { patientId: string; sessionId: string }): Promise<{ id: string; status: string; signedAt: string }>;
      listRadiographs(patientId: string): Promise<Array<{ id: string; fdiCode: string | null; imageType: string; label: string; mimeType: string; byteSize: number; sha256: string; uploadedAt: string; uploadedBy: string }>>;
      getRadiograph(input: { patientId: string; radiographId: string }): Promise<{ id: string; fdiCode: string | null; imageType: string; label: string; mimeType: string; byteSize: number; uploadedAt: string; base64: string }>;
      listTreatmentPlans(patientId: string): Promise<Array<{ id: string; title: string; status: string; currency: string; totalAmountPaise: number; notes: string; createdAt: string; updatedAt: string; createdByName: string; itemCount: number }>>;
      createTreatmentPlan(input: { patientId: string; title: string; notes?: string; items: Array<{ procedureName: string; fdiCode?: string | null; quantity: number; unitFeePaise: number }> }): Promise<{ id: string; title: string; status: string; totalAmountPaise: number; items: Array<{ id: string; fdiCode: string | null; procedureName: string; quantity: number; unitFeePaise: number; totalFeePaise: number }> }>;
      listInvoices(patientId: string): Promise<Array<{ id: string; invoiceNumber: string; status: string; subtotalPaise: number; taxPaise: number; totalPaise: number; notes: string; createdAt: string; paidPaise: number }>>;
      createInvoice(input: { patientId: string; treatmentPlanId: string; notes?: string }): Promise<{ id: string; invoiceNumber: string; status: string; totalPaise: number }>;
      issueInvoice(input: { patientId: string; invoiceId: string }): Promise<{ id: string; status: string }>;
      recordInvoicePayment(input: { patientId: string; invoiceId: string; amountPaise: number; paymentMethod: "CASH" | "UPI" | "CARD" | "BANK_TRANSFER" | "OTHER"; reference?: string; notes?: string }): Promise<{ id: string; status: string; paidPaise: number; balancePaise: number }>;
      updateTreatmentPlanStatus(input: { patientId: string; planId: string; status: string }): Promise<{ id: string; title: string; status: string; totalAmountPaise: number }>;
      importRadiograph(input: { patientId: string; imageType: string; label: string; fdiCode?: string }): Promise<{ cancelled: boolean; id?: string; patientId?: string; imageType?: string; label?: string; mimeType?: string; byteSize?: number; fdiCode?: string | null; sha256?: string; uploadedAt?: string }>;
      saveSurfaceItem(input: { patientId: string; sessionId: string; dentitionType: string; fdiCode: string; surfaceCode: string; findingCode: string; lifecycleState: string; notes?: string }): Promise<{ id: string; sessionId: string; lifecycleState: string }>;
      listSurfaceItems(input: { patientId: string; sessionId: string }): Promise<Array<{ id: string; fdiCode: string; surfaceCode: string; dentitionType: string; findingCode: string; lifecycleState: string; notes: string | null; createdByName: string; updatedByName: string }>>;
      listLabOrders(patientId: string): Promise<Array<{ id: string; orderNumber: string; treatmentPlanId: string | null; workType: string; restorationMaterial: string; shade: string; fdiCode: string | null; labName: string; technicianName: string; dueDate: string; status: string; feePaise: number; instructions: string; eventCount: number }>>;
      createLabOrder(input: { patientId: string; treatmentPlanId?: string | null; workType: string; restorationMaterial?: string; shade?: string; fdiCode?: string | null; labName: string; technicianName?: string; dueDate: string; feePaise: number; instructions?: string }): Promise<{ id: string; orderNumber: string; status: string }>;
      updateLabOrderStatus(input: { patientId: string; orderId: string; status: string; note?: string }): Promise<{ id: string; status: string }>;
      listInventoryItems(): Promise<Array<{ id: string; itemName: string; category: string; unit: string; currentQuantityMilli: number; reorderLevelMilli: number; active: number; lowStock: number }>>;
      createInventoryItem(input: { itemName: string; category?: string; unit: string; reorderLevelMilli?: number }): Promise<{ id: string; itemName: string }>;
      moveInventoryStock(input: { itemId: string; movementType: "STOCK_IN" | "STOCK_OUT" | "ADJUSTMENT"; quantityMilli: number; notes?: string }): Promise<{ id: string; currentQuantityMilli: number }>;
      listInventoryMovements(itemId: string): Promise<Array<{ id: string; movementType: string; quantityMilli: number; signedDeltaMilli: number; referenceType: string; referenceId: string | null; notes: string; createdAt: string }>>;
      consumeLabInventory(input: { patientId: string; orderId: string; itemId: string; quantityMilli: number; notes?: string }): Promise<{ id: string; currentQuantityMilli: number }>;
      getLocalDashboardReport(input: { from: string; to: string }): Promise<{ from: string; to: string; generatedAt: string; patients: { total: number; newInRange: number }; appointments: Array<{ status: string; count: number }>; invoices: { billedPaise: number; outstandingPaise: number; issuedCount: number }; collected: { totalPaise: number; paymentCount: number }; revenueByDay: Array<{ day: string; amountPaise: number; payments: number }>; treatmentPlans: Array<{ status: string; count: number; totalPaise: number }>; labOrders: Array<{ status: string; count: number; feePaise: number }>; inventory: { itemCount: number; lowStockCount: number; lowStockItems: Array<{ itemName: string; unit: string; currentQuantityMilli: number; reorderLevelMilli: number }> } }>;
      listTeamMembers(): Promise<Array<{ memberId: string; userId: string; username: string; fullName: string; role: string; active: number; joinedAt: string }>>;
      getClinicSettings(): Promise<{ id: string; name: string; address: string | null; phone: string | null; email: string | null; timezone: string; currency: string; branches: Array<{ id: string; name: string; active: number; createdAt: string }> }>;
      updateClinicSettings(input: { name: string; address?: string; phone?: string; email?: string; timezone: string; currency: string }): Promise<{ id: string; name: string; address: string | null; phone: string | null; email: string | null; timezone: string; currency: string }>;
      createBranch(input: { name: string }): Promise<Array<{ id: string; name: string; active: number; createdAt: string }>>;
      renameBranch(input: { branchId: string; name: string }): Promise<Array<{ id: string; name: string; active: number; createdAt: string }>>;
      setBranchActive(input: { branchId: string; active: boolean }): Promise<Array<{ id: string; name: string; active: number; createdAt: string }>>;
      createTeamMember(input: { username: string; fullName: string; role: string; password: string }): Promise<{ memberId: string; userId: string; username: string; fullName: string; role: string; active: number }>;
      updateTeamMemberRole(input: { memberId: string; role: string }): Promise<{ memberId: string; role: string; active: number }>;
      setTeamMemberActive(input: { memberId: string; active: boolean }): Promise<{ memberId: string; active: number }>;
      resetTeamMemberPassword(input: { memberId: string; password: string }): Promise<{ memberId: string; reset: boolean }>;
      createBackup(input: { passphrase: string }): Promise<{ cancelled: boolean; folderName?: string; createdAt?: string; schemaVersion?: string | null }>;
      verifyBackup(input: { passphrase: string }): Promise<{ cancelled: boolean; valid?: boolean; createdAt?: string; appVersion?: string; schemaVersion?: string; integrity?: string; fileCount?: number }>;
      restoreBackup(input: { passphrase: string }): Promise<{ cancelled: boolean; restarting?: boolean; safetyBackupName?: string; sourceCreatedAt?: string }>;
      registerPatient(input: { fullName: string; phone: string; dateOfBirth?: string; gender: string; address?: string; emergencyContact?: string; phoneRelationLabel?: string; medicalAlerts?: string[]; whatsappOptOut?: boolean; branchId?: string }): Promise<{ id: string; patientCode: string; fullName: string; phone: string; branchId: string; createdAt: string }>;
    };
  }
}
