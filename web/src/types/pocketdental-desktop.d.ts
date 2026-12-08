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
      listBranches(): Promise<Array<{ id: string; name: string }>>;
      registerPatient(input: { fullName: string; phone: string; dateOfBirth?: string; gender: string; address?: string; emergencyContact?: string; phoneRelationLabel?: string; medicalAlerts?: string[]; branchId?: string }): Promise<{ id: string; patientCode: string; fullName: string; phone: string; branchId: string; createdAt: string }>;
    };
  }
}
