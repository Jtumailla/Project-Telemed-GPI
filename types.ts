export enum UserRole {
  PATIENT = 'PATIENT',
  DOCTOR = 'DOCTOR',
  ADMIN = 'ADMIN'
}

export enum AppointmentType {
  GENERAL = 'GENERAL',
  SPECIALIZED = 'SPECIALIZED'
}

export enum AppointmentStatus {
  PENDING_PAYMENT = 'PENDING_PAYMENT',
  SCHEDULED = 'SCHEDULED',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED'
}

export enum DeliveryStatus {
  RECEIVED = 'Recibido en Farmacia',
  PREPARING = 'Preparando Pedido',
  SHIPPING = 'Motorizado en Camino',
  DELIVERED = 'Entregado'
}

export enum Bank {
  PICHINCHA = 'Banco Pichincha',
  GUAYAQUIL = 'Banco Guayaquil',
  PRODUBANCO = 'Produbanco',
  PACIFICO = 'Banco del Pacífico',
  BOLIVARIANO = 'Banco Bolivariano'
}

export interface User {
  id: string;
  name: string;
  email: string;
  password?: string; // stored for simulation purposes only
  role: UserRole;
  cedula: string;
  birthDate?: string;
  phone?: string;
  // Doctor specific fields
  specialty?: string;
  senescytCode?: string;
  mspCertificateUploaded?: boolean;
  avatarUrl?: string;
}

export interface Appointment {
  id: string;
  patientId: string;
  patientName: string;
  doctorId: string;
  doctorName: string;
  type: AppointmentType;
  price: number;
  date: string; // ISO String for simplified demo
  timeSlot: string;
  status: AppointmentStatus;
  symptoms: string;
  teamsLink: string;
  prescription?: Prescription;
}

export interface Prescription {
  id: string;
  medications: {
    name: string;
    dosage: string;
    frequency: string;
    duration: string;
  }[];
  notes: string;
  price?: number; // Added for commission logic
  pharmacySent: boolean;
  deliveryStatus: DeliveryStatus;
  dateIssued: string;
}

export const BANKS_LIST = [
  Bank.PICHINCHA,
  Bank.GUAYAQUIL,
  Bank.PRODUBANCO,
  Bank.PACIFICO,
  Bank.BOLIVARIANO
];

// Mock Doctors for rotation logic (Fallback if no registered doctors)
export const DOCTORS_POOL = [
  { id: 'd1', name: 'Dr. Juan Pérez', specialty: 'Medicina General', senescytCode: '1005-001' },
  { id: 'd2', name: 'Dra. Maria Lopez', specialty: 'Cardiología', senescytCode: '1005-002' },
  { id: 'd3', name: 'Dr. Carlos Andrade', specialty: 'Medicina Interna', senescytCode: '1005-003' },
  { id: 'd4', name: 'Dra. Sofia Viteri', specialty: 'Pediatría', senescytCode: '1005-004' },
  { id: 'd5', name: 'Dr. Luis Torres', specialty: 'Medicina General', senescytCode: '1005-005' },
];