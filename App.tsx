import React, { useState, useEffect, useRef } from 'react';
import { User, UserRole, Appointment, AppointmentType, AppointmentStatus, Prescription, DeliveryStatus, BANKS_LIST, DOCTORS_POOL } from './types';
import { analyzeSymptoms, chatWithSupport } from './services/geminiService';
import { VideoRoom } from './components/VideoRoom';
import emailjs from '@emailjs/browser';
import { jsPDF } from 'jspdf';

// --- CONFIGURACIÓN DE SERVICIOS ---
// NOTA: Estas constantes ahora sirven como valores por defecto o fallback.
// La configuración real se leerá preferiblemente desde localStorage (configurada en el Admin Panel).
const DEFAULT_EMAILJS_SERVICE_ID = 'TU_SERVICE_ID'; 
const DEFAULT_EMAILJS_TEMPLATE_ID = 'TU_TEMPLATE_ID'; 
const DEFAULT_EMAILJS_PUBLIC_KEY = 'TU_PUBLIC_KEY'; 

// --- Helper Components ---

const LoadingSpinner = () => (
  <div className="flex justify-center items-center p-4">
    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-medical-600"></div>
  </div>
);

// PROCESSING OVERLAY (New)
const ProcessingOverlay = ({ status }: { status: string }) => (
  <div className="fixed inset-0 bg-black/80 z-[60] flex flex-col items-center justify-center text-white animate-fade-in">
    <div className="w-16 h-16 border-4 border-medical-500 border-t-transparent rounded-full animate-spin mb-6"></div>
    <h3 className="text-xl font-bold tracking-wider mb-2">TELEMED SYSTEM</h3>
    <p className="text-medical-200 animate-pulse">{status}</p>
  </div>
);

// TOAST NOTIFICATION COMPONENT
const NotificationToast = ({ message, type, onClose }: { message: string, type: 'success' | 'info' | 'email' | 'warning', onClose: () => void }) => {
  useEffect(() => {
    const timer = setTimeout(onClose, 6000);
    return () => clearTimeout(timer);
  }, [onClose]);

  let icon = <i className="fas fa-bell"></i>;
  let bgClass = 'bg-blue-600';
  let title = 'Notificación';

  if (type === 'success') {
    icon = <i className="fab fa-whatsapp"></i>;
    bgClass = 'bg-[#25D366]';
    title = 'WhatsApp Enviado';
  } else if (type === 'email') {
    icon = <i className="fas fa-envelope"></i>;
    bgClass = 'bg-slate-800';
    title = 'Correo Enviado';
  } else if (type === 'warning') {
    icon = <i className="fas fa-exclamation-triangle"></i>;
    bgClass = 'bg-orange-500';
    title = 'Atención';
  }

  return (
    <div className={`fixed top-20 right-5 z-[100] p-4 rounded-lg shadow-2xl flex items-center gap-3 animate-slide-in-right ${bgClass} text-white min-w-[300px]`}>
      <div className="text-2xl">{icon}</div>
      <div>
        <h4 className="font-bold text-sm">{title}</h4>
        <p className="text-xs opacity-90">{message}</p>
      </div>
      <button onClick={onClose} className="ml-2 hover:text-slate-200"><i className="fas fa-times"></i></button>
    </div>
  );
};

// APPOINTMENT REMINDER BANNER
const AppointmentReminder = ({ appointment }: { appointment: Appointment }) => {
  if (!appointment) return null;
  
  return (
    <div className="bg-amber-50 border-l-4 border-amber-500 p-4 rounded-r-lg shadow-sm mb-6 flex flex-col md:flex-row justify-between items-center gap-4 animate-pulse-slow">
      <div className="flex items-center gap-3">
         <div className="bg-amber-100 p-2 rounded-full text-amber-600">
           <i className="fas fa-clock text-xl"></i>
         </div>
         <div>
           <h4 className="font-bold text-amber-900">Recordatorio de Cita Pendiente</h4>
           <p className="text-sm text-amber-800">Tienes una consulta con <span className="font-bold">{appointment.doctorName}</span> programada para hoy a las <span className="font-bold">{appointment.timeSlot}</span>.</p>
           <p className="text-xs text-amber-600 mt-1"><i className="fas fa-link mr-1"></i> El enlace de Teams fue enviado a tu WhatsApp.</p>
         </div>
      </div>
      <a 
        href={appointment.teamsLink} 
        target="_blank" 
        rel="noreferrer"
        className="whitespace-nowrap bg-amber-600 text-white px-5 py-2 rounded-lg font-bold hover:bg-amber-700 transition shadow-md flex items-center gap-2"
      >
        <i className="fas fa-video"></i> Unirse Ahora
      </a>
    </div>
  );
};

const PharmacyTracker = ({ status }: { status: DeliveryStatus }) => {
  const steps = [DeliveryStatus.RECEIVED, DeliveryStatus.PREPARING, DeliveryStatus.SHIPPING, DeliveryStatus.DELIVERED];
  const currentIdx = steps.indexOf(status);

  return (
    <div className="mt-4">
      <h5 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">Estado del Delivery (Farmacia Aliada)</h5>
      <div className="relative flex items-center justify-between">
        <div className="absolute left-0 top-1/2 -translate-y-1/2 w-full h-1 bg-slate-100 -z-10"></div>
        <div className={`absolute left-0 top-1/2 -translate-y-1/2 h-1 bg-green-500 -z-10 transition-all duration-1000`} style={{ width: `${(currentIdx / (steps.length - 1)) * 100}%` }}></div>
        
        {steps.map((step, idx) => (
          <div key={step} className="flex flex-col items-center">
            <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] border-2 transition-colors ${idx <= currentIdx ? 'bg-green-500 border-green-500 text-white' : 'bg-white border-slate-300 text-slate-300'}`}>
              {idx <= currentIdx && <i className="fas fa-check"></i>}
            </div>
            <span className={`text-[9px] mt-1 font-medium ${idx <= currentIdx ? 'text-green-700' : 'text-slate-400'}`}>
              {idx === 0 ? 'Recibido' : idx === 1 ? 'Preparando' : idx === 2 ? 'En Camino' : 'Entregado'}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-2 bg-green-50 text-green-800 text-xs p-2 rounded text-center border border-green-100">
        <i className="fas fa-motorcycle mr-1"></i> {status}
      </div>
    </div>
  );
};

// --- CHARTS COMPONENTS (Admin) ---

// 1. Simple CSS Conic Gradient Donut Chart
const RevenueChart = ({ platform, doctors, pharmacy }: { platform: number, doctors: number, pharmacy: number }) => {
  const total = platform + doctors + pharmacy;
  if (total === 0) return <div className="text-center text-slate-400 text-xs py-10">Sin datos financieros</div>;

  const pPlatform = (platform / total) * 100;
  const pDoctors = (doctors / total) * 100;
  // const pPharmacy = (pharmacy / total) * 100; // Remaining

  return (
    <div className="flex items-center justify-center gap-8">
      <div className="relative w-40 h-40 rounded-full bg-slate-100 shadow-inner" style={{
        background: `conic-gradient(
          #0ea5e9 0% ${pPlatform}%, 
          #fb923c ${pPlatform}% ${pPlatform + pDoctors}%, 
          #22c55e ${pPlatform + pDoctors}% 100%
        )`
      }}>
        <div className="absolute inset-4 bg-white rounded-full flex items-center justify-center flex-col">
           <span className="text-xs text-slate-400">Total Movido</span>
           <span className="font-bold text-slate-800">${total.toFixed(2)}</span>
        </div>
      </div>
      <div className="space-y-2 text-xs">
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 bg-medical-500 rounded-sm"></div>
          <span className="text-slate-600">Plataforma (20%) - <b>${platform.toFixed(2)}</b></span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 bg-orange-400 rounded-sm"></div>
          <span className="text-slate-600">Médicos (80%) - <b>${doctors.toFixed(2)}</b></span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 bg-green-500 rounded-sm"></div>
          <span className="text-slate-600">Farmacia ($0.80) - <b>${pharmacy.toFixed(2)}</b></span>
        </div>
      </div>
    </div>
  );
};

// 2. Simple SVG Bar Chart for Doctors
const DoctorPerformanceChart = ({ appointments }: { appointments: Appointment[] }) => {
  // Count appointments per doctor
  const counts: Record<string, number> = {};
  appointments.forEach(a => {
    counts[a.doctorName] = (counts[a.doctorName] || 0) + 1;
  });
  
  const data = Object.keys(counts).map(name => ({ name, value: counts[name] }));
  const maxVal = Math.max(...data.map(d => d.value), 1); // Avoid div by zero

  if (data.length === 0) return <div className="text-center text-slate-400 text-xs py-10">Sin datos de actividad</div>;

  return (
    <div className="w-full space-y-3">
       {data.map((d, i) => (
         <div key={i} className="flex items-center gap-2 text-xs">
            <span className="w-24 text-right truncate text-slate-500" title={d.name}>{d.name}</span>
            <div className="flex-1 h-3 bg-slate-100 rounded-full overflow-hidden">
               <div 
                 className="h-full bg-medical-600 rounded-full" 
                 style={{ width: `${(d.value / maxVal) * 100}%` }}
               ></div>
            </div>
            <span className="w-6 font-bold text-slate-700">{d.value}</span>
         </div>
       ))}
    </div>
  );
};


// --- CHATBOT COMPONENT ---
const HomeChatbot = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<{sender: 'user'|'bot', text: string}[]>([
    {sender: 'bot', text: '¡Hola! Soy Teo, tu asistente virtual de TELEMED 🤖. ¿En qué puedo ayudarte hoy? Pregúntame por horarios, precios o doctores disponibles.'}
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isOpen]);

  const handleSend = async () => {
    if (!input.trim()) return;
    
    const userMsg = input;
    setInput('');
    setMessages(prev => [...prev, {sender: 'user', text: userMsg}]);
    setLoading(true);

    // Construct Context for the AI
    const doctorsContext = DOCTORS_POOL.map((d, index) => {
       // Reverse engineer the time slot logic: index = hour/2 % pool_length
       // To simplify for the bot, we'll just list them.
       return `- ${d.name} (${d.specialty}). Horarios rotativos cada 2 horas comenzando 8 AM.`;
    }).join('\n');

    const systemInfo = `
      LISTA DE DOCTORES:
      ${doctorsContext}
      
      PRECIOS:
      - Consulta General: $25
      - Especialidad: $35
      
      BANCOS ACEPTADOS:
      ${BANKS_LIST.join(', ')}
      
      FUNCIONAMIENTO:
      El paciente se registra, elige cita, paga por transferencia y entra a videollamada por Teams.
      Recetas se envían a domicilio por Farmacia Aliada.
    `;

    const reply = await chatWithSupport(userMsg, systemInfo);
    
    setMessages(prev => [...prev, {sender: 'bot', text: reply}]);
    setLoading(false);
  };

  return (
    <div className="fixed bottom-6 right-6 z-50 flex flex-col items-end">
      {/* Chat Window */}
      {isOpen && (
        <div className="mb-4 w-80 md:w-96 bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-200 animate-scale-in flex flex-col max-h-[500px]">
          <div className="bg-medical-600 p-4 text-white flex justify-between items-center shadow-md">
            <div className="flex items-center gap-2">
              <div className="bg-white/20 p-1.5 rounded-full"><i className="fas fa-robot text-sm"></i></div>
              <div>
                <h3 className="font-bold text-sm">Asistente TELEMED</h3>
                <p className="text-xs text-medical-100 flex items-center gap-1"><span className="w-1.5 h-1.5 bg-green-400 rounded-full animate-pulse"></span> En línea</p>
              </div>
            </div>
            <button onClick={() => setIsOpen(false)} className="hover:text-medical-200"><i className="fas fa-times"></i></button>
          </div>
          
          <div className="flex-1 bg-slate-50 p-4 overflow-y-auto h-80" ref={scrollRef}>
             {messages.map((m, i) => (
               <div key={i} className={`flex mb-3 ${m.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
                  {m.sender === 'bot' && <div className="w-6 h-6 rounded-full bg-medical-100 border border-medical-200 flex items-center justify-center text-[10px] mr-2 shrink-0 mt-1">🤖</div>}
                  <div className={`p-3 text-sm rounded-xl shadow-sm max-w-[80%] ${m.sender === 'user' ? 'bg-medical-600 text-white rounded-tr-none' : 'bg-white text-slate-700 border border-slate-200 rounded-tl-none'}`}>
                    {m.text}
                  </div>
               </div>
             ))}
             {loading && (
               <div className="flex justify-start mb-3">
                  <div className="w-6 h-6 rounded-full bg-medical-100 mr-2"></div>
                  <div className="bg-white p-3 rounded-xl border border-slate-200 flex gap-1">
                    <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce"></span>
                    <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce delay-75"></span>
                    <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce delay-150"></span>
                  </div>
               </div>
             )}
          </div>

          <div className="p-3 bg-white border-t border-slate-100">
             <div className="relative">
                <input 
                  type="text" 
                  className="w-full bg-slate-100 rounded-full pl-4 pr-10 py-2.5 text-sm focus:ring-2 focus:ring-medical-500 outline-none transition-all"
                  placeholder="Escribe tu consulta..."
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && handleSend()}
                />
                <button 
                  onClick={handleSend}
                  className="absolute right-1.5 top-1.5 p-1.5 bg-medical-600 text-white rounded-full h-7 w-7 flex items-center justify-center hover:bg-medical-700 transition"
                >
                  <i className="fas fa-paper-plane text-xs"></i>
                </button>
             </div>
             <p className="text-[9px] text-center text-slate-400 mt-2">IA impulsada por Gemini - Puede cometer errores.</p>
          </div>
        </div>
      )}

      {/* Toggle Button */}
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className={`h-14 w-14 rounded-full shadow-lg flex items-center justify-center transition-all duration-300 hover:scale-110 ${isOpen ? 'bg-slate-700 rotate-90' : 'bg-gradient-to-tr from-medical-500 to-medical-700 animate-bounce-slow'}`}
      >
        <i className={`fas ${isOpen ? 'fa-times' : 'fa-comment-medical'} text-white text-2xl`}></i>
      </button>
    </div>
  );
};


function App() {
  // --- Global State / "Database" ---
  const [dbUsers, setDbUsers] = useState<User[]>([]);
  const [currentUser, setCurrentUser] = useState<User | null>(null);

  // --- Auth State ---
  const [authMode, setAuthMode] = useState<'LOGIN' | 'REGISTER_CHOICE' | 'REGISTER_PATIENT' | 'REGISTER_DOCTOR'>('LOGIN');
  
  // Login Form
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [loginRole, setLoginRole] = useState<UserRole>(UserRole.PATIENT);
  const [loginAcceptedTerms, setLoginAcceptedTerms] = useState(false);

  // Registration Form
  const [regForm, setRegForm] = useState({
    name: '',
    cedula: '',
    birthDate: '',
    phone: '',
    email: '',
    password: '',
    confirmPassword: '',
    specialty: 'Medicina General',
    senescytCode: '',
    mspFile: null as File | null,
    acceptedTerms: false
  });

  // --- App Feature State ---
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [showVideoForId, setShowVideoForId] = useState<string | null>(null);
  
  // Notification State
  const [notification, setNotification] = useState<{msg: string, type: 'success'|'info'|'email'|'warning'} | null>(null);
  // Processing Overlay State
  const [isProcessing, setIsProcessing] = useState<string | null>(null);

  // Booking State
  const [bookingStep, setBookingStep] = useState(1);
  const [selectedType, setSelectedType] = useState<AppointmentType>(AppointmentType.GENERAL);
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedTime, setSelectedTime] = useState('');
  const [selectedBankOrigin, setSelectedBankOrigin] = useState('');
  const [selectedBankDest, setSelectedBankDest] = useState('');
  const [symptoms, setSymptoms] = useState('');
  const [aiAnalysis, setAiAnalysis] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  
  // New State for WhatsApp Demo
  const [lastBookedAppt, setLastBookedAppt] = useState<Appointment | null>(null);

  // Doctor Action State (Dashboard fallback)
  const [prescribingForId, setPrescribingForId] = useState<string | null>(null);
  const [prescriptionMed, setPrescriptionMed] = useState('');
  const [prescriptionDose, setPrescriptionDose] = useState('');
  const [prescriptionNotes, setPrescriptionNotes] = useState('');
  const [prescriptionPrice, setPrescriptionPrice] = useState('');

  // --- EMAIL CONFIG STATE (ADMIN) ---
  const [emailConfig, setEmailConfig] = useState({
    serviceId: '',
    templateId: '',
    publicKey: ''
  });

  // --- Initialization / Persistence ---
  useEffect(() => {
    // Load "Database" from LocalStorage on mount with Error Handling
    try {
      const savedUsers = localStorage.getItem('TELEMED_USERS');
      if (savedUsers) {
        setDbUsers(JSON.parse(savedUsers));
      }
    } catch (e) {
      console.error("Error loading users from DB", e);
    }

    try {
      const savedAppts = localStorage.getItem('TELEMED_APPTS');
      if (savedAppts) {
        setAppointments(JSON.parse(savedAppts));
      }
    } catch (e) {
      console.error("Error loading appointments from DB", e);
    }

    // Load Email Config
    try {
      const savedConfig = localStorage.getItem('EMAILJS_CONFIG');
      if (savedConfig) {
        const parsed = JSON.parse(savedConfig);
        setEmailConfig(parsed);
        // Init if public key exists
        if (parsed.publicKey) {
          emailjs.init(parsed.publicKey);
        }
      }
    } catch (e) {
      console.error("Error loading email config", e);
    }
  }, []);

  // Update "Database" when data changes
  const saveUserToDb = (newUser: User) => {
    const updatedUsers = [...dbUsers, newUser];
    setDbUsers(updatedUsers);
    localStorage.setItem('TELEMED_USERS', JSON.stringify(updatedUsers));
  };

  const updateAppointments = (newAppts: Appointment[]) => {
    setAppointments(newAppts);
    localStorage.setItem('TELEMED_APPTS', JSON.stringify(newAppts));
  };

  const saveEmailConfig = (newConfig: typeof emailConfig) => {
    setEmailConfig(newConfig);
    localStorage.setItem('EMAILJS_CONFIG', JSON.stringify(newConfig));
    if (newConfig.publicKey) {
      emailjs.init(newConfig.publicKey);
      setNotification({ msg: 'Configuración de EmailJS guardada y activada.', type: 'success' });
    }
  };

  // --- PDF GENERATOR (Real Receipt) ---
  const generatePDFReceipt = (appt: Appointment) => {
    const doc = new jsPDF();
    
    // Header (Logo simulation)
    doc.setFillColor(14, 165, 233); // Medical Blue
    doc.rect(0, 0, 210, 30, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(22);
    doc.setFont("helvetica", "bold");
    doc.text("TELEMED ECUADOR", 105, 20, { align: "center" });
    
    // Title
    doc.setTextColor(40, 40, 40);
    doc.setFontSize(16);
    doc.text("COMPROBANTE DE PAGO ELECTRÓNICO", 105, 50, { align: "center" });
    
    // Transaction Details
    doc.setFontSize(12);
    doc.setFont("helvetica", "normal");
    
    const startY = 70;
    const lineHeight = 10;
    
    doc.text(`ID Transacción: ${appt.id}`, 20, startY);
    doc.text(`Fecha de Emisión: ${new Date().toLocaleDateString()}`, 20, startY + lineHeight);
    doc.text(`Paciente: ${appt.patientName}`, 20, startY + lineHeight * 2);
    doc.text(`Cédula: ${currentUser?.cedula || 'N/A'}`, 20, startY + lineHeight * 3);
    
    doc.setDrawColor(200, 200, 200);
    doc.line(20, startY + lineHeight * 4, 190, startY + lineHeight * 4);
    
    // Service Details
    doc.setFont("helvetica", "bold");
    doc.text("Detalle del Servicio:", 20, startY + lineHeight * 5 + 5);
    doc.setFont("helvetica", "normal");
    
    doc.text(`Servicio: ${appt.type === AppointmentType.GENERAL ? 'Consulta Medicina General' : 'Consulta Especialidad'}`, 20, startY + lineHeight * 6 + 5);
    doc.text(`Médico Asignado: ${appt.doctorName}`, 20, startY + lineHeight * 7 + 5);
    doc.text(`Fecha Cita: ${appt.date}`, 20, startY + lineHeight * 8 + 5);
    doc.text(`Hora: ${appt.timeSlot}`, 20, startY + lineHeight * 9 + 5);
    
    // Total
    doc.setFontSize(16);
    doc.setFont("helvetica", "bold");
    doc.text(`TOTAL PAGADO: $${appt.price.toFixed(2)} USD`, 190, startY + lineHeight * 11, { align: "right" });
    
    // Footer
    doc.setFontSize(10);
    doc.setFont("helvetica", "italic");
    doc.setTextColor(100, 100, 100);
    doc.text("Este documento tiene validez como comprobante de reserva en la plataforma TELEMED.", 105, 280, { align: "center" });
    doc.text("Sur de Quito - Ecuador", 105, 285, { align: "center" });
    
    doc.save(`Recibo_TELEMED_${appt.id}.pdf`);
  };

  // --- REAL EMAIL SENDER ---
  const sendRealEmail = (appt: Appointment) => {
     // 1. Try to use stored config
     const serviceId = emailConfig.serviceId || DEFAULT_EMAILJS_SERVICE_ID;
     const templateId = emailConfig.templateId || DEFAULT_EMAILJS_TEMPLATE_ID;
     const publicKey = emailConfig.publicKey || DEFAULT_EMAILJS_PUBLIC_KEY;

     // 2. Validate
     if (serviceId === 'TU_SERVICE_ID' || !publicKey) {
         setNotification({ 
             msg: '⚠️ Correo NO enviado: Falta configurar EmailJS en el Panel Admin.', 
             type: 'warning' 
         });
         return;
     }

     const templateParams = {
        to_name: appt.patientName,
        to_email: currentUser?.email,
        doctor_name: appt.doctorName,
        date: appt.date,
        time: appt.timeSlot,
        link: appt.teamsLink,
        price: appt.price
     };

     emailjs.send(serviceId, templateId, templateParams)
        .then((response) => {
           console.log('SUCCESS EMAIL!', response.status, response.text);
           setNotification({ msg: `📧 Correo de confirmación enviado exitosamente a ${currentUser?.email}`, type: 'email' });
        }, (err) => {
           console.log('FAILED EMAIL...', err);
           setNotification({ msg: 'Error enviando correo. Verifique credenciales.', type: 'warning' });
        });
  };

  // --- Report Generation (CSV) ---
  const handleDownloadReport = () => {
    if (appointments.length === 0) {
      alert("No hay datos para generar el reporte.");
      return;
    }

    const headers = "ID Cita,Fecha,Hora,Paciente,Doctor,Tipo,Estado,Precio Total,Receta Medicamento,Receta Precio,Comision Farmacia,Ingreso Neto Plataforma (20%)";
    const rows = appointments.map(app => {
       const hasComm = app.prescription && (app.prescription.price || 0) > 5;
       const pharmComm = hasComm ? 0.80 : 0;
       const platComm = app.price * 0.20;
       
       return [
         app.id,
         app.date,
         app.timeSlot,
         `"${app.patientName}"`,
         `"${app.doctorName}"`,
         app.type,
         app.status,
         app.price,
         `"${app.prescription?.medications[0]?.name || ''}"`,
         app.prescription?.price || 0,
         pharmComm,
         platComm
       ].join(',');
    });

    const csvContent = "data:text/csv;charset=utf-8," + headers + "\n" + rows.join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `TELEMED_Reporte_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // --- Auth Handlers ---

  const handleRegister = (role: UserRole) => {
    console.log("Intentando registrar:", regForm);

    // Explicit Validation
    if (!regForm.name.trim()) return alert("Por favor ingrese su Nombre Completo.");
    if (!regForm.cedula.trim()) return alert("Por favor ingrese su número de Cédula.");
    if (!regForm.birthDate) return alert("Por favor seleccione su Fecha de Nacimiento.");
    if (!regForm.phone.trim()) return alert("Por favor ingrese su número de Teléfono.");
    if (!regForm.email.trim()) return alert("Por favor ingrese su Correo Electrónico.");
    if (!regForm.password) return alert("Por favor cree una Contraseña.");
    if (!regForm.confirmPassword) return alert("Por favor confirme su Contraseña.");
    
    if (regForm.password !== regForm.confirmPassword) {
      alert("Las contraseñas no coinciden. Intente nuevamente.");
      return;
    }
    
    if (!regForm.acceptedTerms) {
      alert("Debe marcar la casilla de 'Acepto los Términos y Condiciones' para registrarse.");
      return;
    }

    // Doctor specific validation
    if (role === UserRole.DOCTOR) {
       if (!regForm.senescytCode.trim()) {
         alert("El código SENESCYT es obligatorio para el registro médico.");
         return;
       }
       if (!regForm.mspFile) {
         alert("Es obligatorio adjuntar el certificado MSP (PDF).");
         return;
       }
    }

    // Check if user exists
    if (dbUsers.find(u => u.email === regForm.email.trim())) {
      alert("Este correo electrónico ya está registrado en el sistema. Intente iniciar sesión.");
      return;
    }

    const newUser: User = {
      id: Date.now().toString(),
      name: regForm.name,
      email: regForm.email.trim(),
      password: regForm.password, // In a real app, hash this!
      cedula: regForm.cedula,
      phone: regForm.phone,
      birthDate: regForm.birthDate,
      role: role,
      specialty: role === UserRole.DOCTOR ? regForm.specialty : undefined,
      senescytCode: role === UserRole.DOCTOR ? regForm.senescytCode : undefined,
      mspCertificateUploaded: role === UserRole.DOCTOR ? !!regForm.mspFile : undefined,
      avatarUrl: `https://ui-avatars.com/api/?name=${regForm.name}&background=${role === UserRole.DOCTOR ? '0ea5e9' : 'random'}&color=fff`
    };

    saveUserToDb(newUser);
    
    alert(`¡Registro Exitoso! Bienvenido a TELEMED, ${regForm.name}. Ahora puede iniciar sesión.`);
    
    // Auto-fill login for UX
    setLoginEmail(regForm.email.trim());
    setLoginRole(role);
    setAuthMode('LOGIN');
    
    // Reset form
    setRegForm({
      name: '', cedula: '', birthDate: '', phone: '', email: '', password: '', confirmPassword: '',
      specialty: 'Medicina General', senescytCode: '', mspFile: null, acceptedTerms: false
    });
  };

  const handleLogin = () => {
    if (!loginEmail || !loginPass) {
      alert("Por favor ingrese correo y contraseña.");
      return;
    }
    if (!loginAcceptedTerms) {
        alert("Para ingresar, debe aceptar los Términos y Condiciones marcando la casilla.");
        return;
    }

    // Special Admin Bypass
    if (loginEmail === 'admin2025' && loginPass === 'admin2025' && loginRole === UserRole.ADMIN) {
      const adminUser: User = {
        id: 'admin_master',
        name: 'Administrador General',
        email: 'admin@telemed.ec',
        role: UserRole.ADMIN,
        cedula: '1700000000',
        avatarUrl: 'https://ui-avatars.com/api/?name=Admin&background=000&color=fff'
      };
      setCurrentUser(adminUser);
      return;
    }

    // Find user in DB
    const foundUser = dbUsers.find(u => u.email.toLowerCase() === loginEmail.trim().toLowerCase() && u.password === loginPass && u.role === loginRole);

    if (foundUser) {
      setCurrentUser(foundUser);
    } else {
      // Mock Fallback for Demo if no DB matches (so judges can test without registering)
      if (loginEmail === 'demo@telemed.ec' && loginPass === '1234' && loginRole !== UserRole.ADMIN) {
          const mockUser: User = {
            id: loginRole === UserRole.PATIENT ? 'p_demo' : 'd_demo',
            name: loginRole === UserRole.PATIENT ? 'Paciente Demo' : 'Dr. Demo',
            email: 'demo@telemed.ec',
            role: loginRole,
            cedula: '1799999999',
            phone: '0991234567',
            specialty: loginRole === UserRole.DOCTOR ? 'Medicina General' : undefined,
            senescytCode: loginRole === UserRole.DOCTOR ? '1000-TEST' : undefined,
            avatarUrl: `https://ui-avatars.com/api/?name=${loginRole === UserRole.PATIENT ? 'Demo' : 'Dr'}&background=0ea5e9&color=fff`
          };
          setCurrentUser(mockUser);
          return;
      }
      alert("Credenciales incorrectas. Verifique su correo, contraseña y el perfil seleccionado (Paciente/Médico).");
    }
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setBookingStep(1);
    setSymptoms('');
    setAiAnalysis('');
    setLoginAcceptedTerms(false);
    setLoginEmail('');
    setLoginPass('');
    setLoginRole(UserRole.PATIENT);
    setShowVideoForId(null);
  };

  // --- Appointment Logic ---
  const getDoctorForTime = (hour: number) => {
    // Determine which doctor is on shift
    const index = Math.floor(hour / 2) % DOCTORS_POOL.length;
    return DOCTORS_POOL[index];
  };

  const handleBookAppointment = async () => {
    if (!selectedDate || !selectedTime || !selectedBankOrigin || !selectedBankDest || !symptoms) {
      alert("Por favor complete todos los campos y realice la transferencia.");
      return;
    }

    const hour = parseInt(selectedTime.split(':')[0]);
    const assignedDoctor = getDoctorForTime(hour); 
    const price = selectedType === AppointmentType.GENERAL ? 25 : 35;
    const userPhone = currentUser?.phone || '0999999999';
    const userEmail = currentUser?.email || 'usuario@email.com';

    // 1. START SIMULATION - PROCESSING
    setIsProcessing("Verificando transferencia bancaria...");
    
    // AI Analysis in background
    setIsAnalyzing(true);
    const analysis = await analyzeSymptoms(symptoms);
    setAiAnalysis(analysis);
    setIsAnalyzing(false);

    // 2. SIMULATE STEPS
    setTimeout(() => {
        setIsProcessing("Generando enlace seguro Microsoft Teams...");
        
        setTimeout(() => {
            setIsProcessing("Conectando con servidores de mensajería...");
            
            setTimeout(() => {
                // 3. FINISH PROCESSING & CREATE APPOINTMENT
                const newAppt: Appointment = {
                  id: Date.now().toString(),
                  patientId: currentUser!.id,
                  patientName: currentUser!.name,
                  doctorId: assignedDoctor.id,
                  doctorName: assignedDoctor.name,
                  type: selectedType,
                  price,
                  date: selectedDate,
                  timeSlot: selectedTime,
                  status: AppointmentStatus.SCHEDULED,
                  symptoms: symptoms + `\n\n[IA - Análisis Preliminar]: ${analysis}`,
                  teamsLink: "https://teams.microsoft.com/l/meetup-join/fake-link-123",
                };

                updateAppointments([...appointments, newAppt]);
                setLastBookedAppt(newAppt);
                
                // --- REAL EMAIL SENDING TRIGGER ---
                sendRealEmail(newAppt);

                setIsProcessing(null); // Close Overlay
                setBookingStep(4); // Show Success Screen

                // 4. TRIGGER VISUAL NOTIFICATIONS "PUM"
                setNotification({
                  msg: `✅ WhatsApp enviado al ${userPhone}`,
                  type: 'success'
                });

            }, 1500); // Step 3 Delay
        }, 1500); // Step 2 Delay
    }, 2000); // Step 1 Delay
  };
  
  // WhatsApp Link Generator Helper - UPDATED MESSAGE
  const getWhatsAppLink = (appt: Appointment) => {
    const phone = currentUser?.phone?.replace(/^0/, '593') || '593999999999';
    const message = encodeURIComponent(`Cordial saludo estimado paciente ${appt.patientName},

Se ha agendado exitosamente su cita en TELEMED.

📅 Fecha: ${appt.date}
⏰ Hora: ${appt.timeSlot}
👨‍⚕️ Doctor: ${appt.doctorName}

🔗 Enlace de conexión a Teams:
${appt.teamsLink}

Por favor conéctese 5 minutos antes.

Atentamente,
El Equipo de TELEMED Ecuador`);
    return `https://wa.me/${phone}?text=${message}`;
  };

  // Universal Prescription Handler (Works for Dashboard & Video Call)
  const handleCreatePrescription = (
    apptId: string, 
    data?: { med: string; dose: string; notes: string; price: number }
  ) => {
    
    // Use data passed from args (VideoCall) or from state (Dashboard fallback)
    const med = data?.med || prescriptionMed;
    const dose = data?.dose || prescriptionDose;
    const notes = data?.notes || prescriptionNotes;
    const price = data?.price || parseFloat(prescriptionPrice || '0');

    if (!med || !dose) {
      alert("Faltan datos en la receta");
      return;
    }

    const updated = appointments.map(app => {
      if (app.id === apptId) {
        return {
          ...app,
          status: AppointmentStatus.COMPLETED,
          prescription: {
            id: Date.now().toString(),
            medications: [{
              name: med,
              dosage: dose,
              frequency: 'Cada 8 horas',
              duration: '5 días'
            }],
            notes: notes,
            price: price, // Store price for commission calculation
            pharmacySent: true,
            deliveryStatus: DeliveryStatus.PREPARING,
            dateIssued: new Date().toISOString()
          }
        };
      }
      return app;
    });
    updateAppointments(updated);
    
    // Reset Dashboard form if used
    setPrescribingForId(null);
    setPrescriptionMed('');
    setPrescriptionDose('');
    setPrescriptionNotes('');
    setPrescriptionPrice('');
    
    // Only alert if called from Dashboard (VideoRoom handles its own notifications)
    if (!data) {
      alert("Receta enviada exitosamente a Farmacias Aliadas. Comisión registrada.");
    }
  };

  const scrollToBooking = () => {
    const section = document.getElementById('booking-section');
    if (section) {
      section.scrollIntoView({ behavior: 'smooth' });
    }
  };

  // --- Views ---

  if (showVideoForId && currentUser) {
    const appt = appointments.find(a => a.id === showVideoForId);
    if (appt) {
      return (
        <VideoRoom 
          appointment={appt} 
          userRole={currentUser.role} 
          onEndCall={() => setShowVideoForId(null)}
          onPrescribe={(data) => handleCreatePrescription(appt.id, data)}
        />
      );
    }
  }

  // --- AUTH SCREENS ---

  if (!currentUser) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row relative">
        <HomeChatbot />
        {notification && <NotificationToast message={notification.msg} type={notification.type} onClose={() => setNotification(null)} />}
        {/* Left Side - Brand Info */}
        <div className="md:w-5/12 bg-medical-600 p-8 md:p-12 flex flex-col justify-between text-white relative overflow-hidden">
           <div className="z-10">
            <h1 className="text-4xl font-bold mb-4 tracking-tight"><i className="fas fa-heartbeat mr-2"></i>TELEMED</h1>
            <p className="text-medical-100 text-lg">Tu salud al alcance de un clic. Operando exclusivamente en el Sur de Quito.</p>
          </div>
          <div className="z-10 mt-8 space-y-4">
             <a href="https://n9.cl/5ltu52" target="_blank" rel="noreferrer" className="block p-4 bg-white/10 rounded-lg backdrop-blur-sm hover:bg-white/20 transition-all cursor-pointer group">
               <h3 className="font-bold flex items-center gap-2">
                 <i className="fas fa-file-contract"></i> Legal & Seguro
                 <i className="fas fa-external-link-alt text-xs ml-auto opacity-70 group-hover:opacity-100"></i>
               </h3>
               <p className="text-sm opacity-90 mt-1 group-hover:underline decoration-medical-200 underline-offset-2">
                 Cumplimos con toda la normativa del MSP y Ley de Protección de Datos.
               </p>
             </a>
             <div className="p-4 bg-white/10 rounded-lg backdrop-blur-sm">
               <h3 className="font-bold flex items-center gap-2"><i className="fas fa-user-md"></i> Profesionales Verificados</h3>
               <p className="text-sm opacity-90 mt-1">Médicos con registro SENESCYT validado.</p>
             </div>
          </div>
          {/* Decorative blobs */}
          <div className="absolute -bottom-20 -left-20 w-80 h-80 bg-medical-500 rounded-full opacity-50 blur-3xl"></div>
        </div>

        {/* Right Side - Dynamic Auth Forms */}
        <div className="md:w-7/12 p-6 md:p-12 overflow-y-auto max-h-screen">
          <div className="max-w-xl mx-auto">
            
            {/* Header / Tabs */}
            <div className="flex justify-between items-center mb-8">
               <button 
                 onClick={() => setAuthMode('LOGIN')}
                 className={`text-lg font-bold pb-2 border-b-2 px-4 ${authMode === 'LOGIN' ? 'border-medical-600 text-medical-700' : 'border-transparent text-slate-400'}`}
               >
                 Iniciar Sesión
               </button>
               <button 
                 onClick={() => setAuthMode('REGISTER_CHOICE')}
                 className={`text-lg font-bold pb-2 border-b-2 px-4 ${authMode.startsWith('REGISTER') ? 'border-medical-600 text-medical-700' : 'border-transparent text-slate-400'}`}
               >
                 Registrarse
               </button>
            </div>

            {/* LOGIN FORM */}
            {authMode === 'LOGIN' && (
              <div className="bg-white p-8 rounded-2xl shadow-xl border border-slate-100 animate-fade-in">
                <h2 className="text-2xl font-bold text-slate-800 mb-6">Bienvenido de nuevo</h2>
                
                <div className="flex bg-slate-100 p-1 rounded-lg mb-6">
                  <button onClick={() => setLoginRole(UserRole.PATIENT)} className={`flex-1 py-2 text-sm font-medium rounded-md transition-all ${loginRole === UserRole.PATIENT ? 'bg-white text-medical-700 shadow-sm' : 'text-slate-500'}`}>Paciente</button>
                  <button onClick={() => setLoginRole(UserRole.DOCTOR)} className={`flex-1 py-2 text-sm font-medium rounded-md transition-all ${loginRole === UserRole.DOCTOR ? 'bg-white text-medical-700 shadow-sm' : 'text-slate-500'}`}>Médico</button>
                  <button onClick={() => setLoginRole(UserRole.ADMIN)} className={`flex-1 py-2 text-sm font-medium rounded-md transition-all ${loginRole === UserRole.ADMIN ? 'bg-slate-800 text-white shadow-sm' : 'text-slate-500'}`}>Admin</button>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Correo Electrónico / Usuario</label>
                    <input 
                      type={loginRole === UserRole.ADMIN ? "text" : "email"} 
                      value={loginEmail} 
                      onChange={(e) => setLoginEmail(e.target.value)} 
                      className="w-full px-5 py-4 bg-white text-black text-lg border-2 border-slate-200 rounded-xl focus:border-medical-500 focus:ring-0 outline-none transition-all placeholder-slate-400 shadow-sm"
                      placeholder={loginRole === UserRole.ADMIN ? "admin2025" : "ejemplo@correo.com"} 
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Contraseña</label>
                    <input 
                      type="password" 
                      value={loginPass} 
                      onChange={(e) => setLoginPass(e.target.value)} 
                      className="w-full px-5 py-4 bg-white text-black text-lg border-2 border-slate-200 rounded-xl focus:border-medical-500 focus:ring-0 outline-none transition-all placeholder-slate-400 shadow-sm"
                      placeholder="••••••••" 
                    />
                  </div>
                  <div className="flex items-start gap-2 pt-2 bg-slate-50 p-2 rounded border border-slate-100 cursor-pointer" onClick={() => setLoginAcceptedTerms(!loginAcceptedTerms)}>
                    <input type="checkbox" checked={loginAcceptedTerms} onChange={(e) => setLoginAcceptedTerms(e.target.checked)} className="mt-1" />
                    <p className="text-xs text-slate-500 select-none">He leído y acepto los <span className="text-medical-600 font-bold">Términos y Condiciones</span> y la Política de Privacidad.</p>
                  </div>
                  <button onClick={handleLogin} className="w-full bg-medical-600 text-white py-4 rounded-xl font-bold hover:bg-medical-700 transition shadow-lg mt-2 text-lg">Ingresar</button>
                </div>
              </div>
            )}

            {/* REGISTER CHOICE */}
            {authMode === 'REGISTER_CHOICE' && (
               <div className="grid gap-6 animate-fade-in">
                  <div 
                    onClick={() => setAuthMode('REGISTER_PATIENT')}
                    className="cursor-pointer bg-white p-6 rounded-2xl shadow-md border-2 border-slate-100 hover:border-medical-500 transition group"
                  >
                    <div className="bg-blue-100 w-12 h-12 rounded-full flex items-center justify-center text-blue-600 text-xl mb-4 group-hover:scale-110 transition"><i className="fas fa-user-injured"></i></div>
                    <h3 className="text-xl font-bold text-slate-800">Soy Paciente</h3>
                    <p className="text-slate-500 text-sm">Busco atención médica de calidad desde casa.</p>
                  </div>
                  <div 
                    onClick={() => setAuthMode('REGISTER_DOCTOR')}
                    className="cursor-pointer bg-white p-6 rounded-2xl shadow-md border-2 border-slate-100 hover:border-medical-500 transition group"
                  >
                     <div className="bg-emerald-100 w-12 h-12 rounded-full flex items-center justify-center text-emerald-600 text-xl mb-4 group-hover:scale-110 transition"><i className="fas fa-user-md"></i></div>
                     <h3 className="text-xl font-bold text-slate-800">Soy Médico</h3>
                     <p className="text-slate-500 text-sm">Quiero brindar mis servicios profesionales.</p>
                  </div>
               </div>
            )}

            {/* REGISTER FORM (PATIENT & DOCTOR) */}
            {(authMode === 'REGISTER_PATIENT' || authMode === 'REGISTER_DOCTOR') && (
              <div className="bg-white p-8 rounded-2xl shadow-xl border border-slate-100 animate-fade-in">
                 <button onClick={() => setAuthMode('REGISTER_CHOICE')} className="text-sm text-slate-500 mb-4 hover:text-medical-600"><i className="fas fa-arrow-left"></i> Volver</button>
                 <h2 className="text-2xl font-bold text-slate-800 mb-2">Registro de {authMode === 'REGISTER_PATIENT' ? 'Paciente' : 'Médico'}</h2>
                 <p className="text-xs text-slate-500 mb-6 bg-yellow-50 p-2 rounded border border-yellow-100">
                   <i className="fas fa-info-circle mr-1"></i> Todos los datos son almacenados de forma segura cumpliendo las leyes de Ecuador.
                 </p>

                 <div className="grid md:grid-cols-2 gap-4">
                    <div className="col-span-2">
                       <label className="block text-xs font-bold text-slate-700 mb-1">Nombre Completo</label>
                       <input 
                         type="text" 
                         value={regForm.name} 
                         onChange={e => setRegForm({...regForm, name: e.target.value})} 
                         className="w-full px-4 py-3 bg-white text-black text-base border border-slate-300 rounded-lg focus:ring-2 focus:ring-medical-500 outline-none shadow-sm"
                         placeholder="Nombres y Apellidos" 
                       />
                    </div>
                    <div>
                       <label className="block text-xs font-bold text-slate-700 mb-1">Cédula</label>
                       <input 
                         type="text" 
                         maxLength={10} 
                         value={regForm.cedula} 
                         onChange={e => setRegForm({...regForm, cedula: e.target.value})} 
                         className="w-full px-4 py-3 bg-white text-black text-base border border-slate-300 rounded-lg focus:ring-2 focus:ring-medical-500 outline-none shadow-sm"
                         placeholder="1710..." 
                       />
                    </div>
                    <div>
                       <label className="block text-xs font-bold text-slate-700 mb-1">Fecha de Nacimiento</label>
                       <input 
                         type="date" 
                         value={regForm.birthDate} 
                         onChange={e => setRegForm({...regForm, birthDate: e.target.value})} 
                         className="w-full px-4 py-3 bg-white text-black text-base border border-slate-300 rounded-lg focus:ring-2 focus:ring-medical-500 outline-none shadow-sm"
                       />
                    </div>
                    <div>
                       <label className="block text-xs font-bold text-slate-700 mb-1">Teléfono</label>
                       <input 
                         type="tel" 
                         value={regForm.phone} 
                         onChange={e => setRegForm({...regForm, phone: e.target.value})} 
                         className="w-full px-4 py-3 bg-white text-black text-base border border-slate-300 rounded-lg focus:ring-2 focus:ring-medical-500 outline-none shadow-sm"
                         placeholder="099..." 
                       />
                    </div>
                    <div>
                       <label className="block text-xs font-bold text-slate-700 mb-1">Correo Electrónico</label>
                       <input 
                         type="email" 
                         value={regForm.email} 
                         onChange={e => setRegForm({...regForm, email: e.target.value})} 
                         className="w-full px-4 py-3 bg-white text-black text-base border border-slate-300 rounded-lg focus:ring-2 focus:ring-medical-500 outline-none shadow-sm"
                         placeholder="email@ejemplo.com" 
                       />
                    </div>
                    
                    {/* DOCTOR SPECIFIC FIELDS */}
                    {authMode === 'REGISTER_DOCTOR' && (
                      <>
                        <div className="col-span-2 border-t pt-4 mt-2">
                          <h4 className="text-sm font-bold text-medical-700 mb-2">Verificación Profesional</h4>
                        </div>
                        <div className="col-span-2 md:col-span-1">
                          <label className="block text-xs font-bold text-slate-700 mb-1">Especialidad</label>
                          <select 
                            value={regForm.specialty} 
                            onChange={e => setRegForm({...regForm, specialty: e.target.value})}
                            className="w-full px-4 py-3 bg-white text-black text-base border border-slate-300 rounded-lg focus:ring-2 focus:ring-medical-500 outline-none shadow-sm"
                          >
                            <option value="Medicina General">Medicina General</option>
                            <option value="Cardiología">Cardiología</option>
                            <option value="Pediatría">Pediatría</option>
                            <option value="Ginecología">Ginecología</option>
                            <option value="Medicina Interna">Medicina Interna</option>
                          </select>
                        </div>
                        <div className="col-span-2 md:col-span-1">
                           <label className="block text-xs font-bold text-slate-700 mb-1">Código SENESCYT</label>
                           <input 
                             type="text" 
                             value={regForm.senescytCode} 
                             onChange={e => setRegForm({...regForm, senescytCode: e.target.value})} 
                             className="w-full px-4 py-3 bg-white text-black text-base border border-slate-300 rounded-lg focus:ring-2 focus:ring-medical-500 outline-none shadow-sm"
                             placeholder="Ej: 1005-2021-123456" 
                           />
                           <p className="text-[10px] text-slate-400 mt-1">Número de registro oficial de título en Ecuador.</p>
                        </div>
                        <div className="col-span-2">
                           <label className="block text-xs font-bold text-slate-700 mb-1">Certificado MSP (PDF)</label>
                           <input 
                             type="file" 
                             accept=".pdf" 
                             onChange={e => setRegForm({...regForm, mspFile: e.target.files?.[0] || null})} 
                             className="w-full text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-medical-50 file:text-medical-700 hover:file:bg-medical-100"
                           />
                        </div>
                      </>
                    )}

                    <div className="col-span-2 border-t pt-4 mt-2">
                       <label className="block text-xs font-bold text-slate-700 mb-1">Contraseña</label>
                       <input 
                         type="password" 
                         value={regForm.password} 
                         onChange={e => setRegForm({...regForm, password: e.target.value})} 
                         className="w-full px-4 py-3 bg-white text-black text-base border border-slate-300 rounded-lg focus:ring-2 focus:ring-medical-500 outline-none shadow-sm mb-2"
                         placeholder="Crear contraseña" 
                       />
                       <input 
                         type="password" 
                         value={regForm.confirmPassword} 
                         onChange={e => setRegForm({...regForm, confirmPassword: e.target.value})} 
                         className="w-full px-4 py-3 bg-white text-black text-base border border-slate-300 rounded-lg focus:ring-2 focus:ring-medical-500 outline-none shadow-sm"
                         placeholder="Confirmar contraseña" 
                       />
                    </div>
                 </div>

                 <div className="mt-6">
                    <div className="flex items-start gap-2 mb-4 bg-slate-50 p-3 rounded border border-slate-100 cursor-pointer" onClick={() => setRegForm({...regForm, acceptedTerms: !regForm.acceptedTerms})}>
                      <input type="checkbox" checked={regForm.acceptedTerms} onChange={e => setRegForm({...regForm, acceptedTerms: e.target.checked})} className="mt-1" />
                      <p className="text-xs text-slate-500 select-none">Acepto los <a href="#" className="text-medical-600 underline">Términos y Condiciones</a> y autorizo el tratamiento de mis datos personales conforme a la Ley.</p>
                    </div>
                    <button 
                      type="button"
                      onClick={() => handleRegister(authMode === 'REGISTER_PATIENT' ? UserRole.PATIENT : UserRole.DOCTOR)}
                      className="w-full bg-slate-900 text-white py-4 rounded-xl font-bold hover:bg-slate-800 transition shadow-lg text-lg"
                    >
                      Registrarme como {authMode === 'REGISTER_PATIENT' ? 'Paciente' : 'Médico'}
                    </button>
                 </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // --- LOGGED IN APP ---

  return (
    <div className="min-h-screen bg-slate-50 relative">
      <HomeChatbot />
      {isProcessing && <ProcessingOverlay status={isProcessing} />}
      {notification && <NotificationToast message={notification.msg} type={notification.type} onClose={() => setNotification(null)} />}
      
      {/* Navbar */}
      <nav className="bg-white shadow-sm sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16">
            <div className="flex items-center cursor-pointer" onClick={() => window.scrollTo(0,0)}>
              <i className="fas fa-heartbeat text-medical-600 text-2xl mr-2"></i>
              <span className="font-bold text-xl text-slate-800 tracking-tight">TELEMED</span>
              <span className="ml-3 px-2 py-0.5 rounded bg-medical-100 text-medical-800 text-xs font-semibold uppercase tracking-wide">Sur de Quito</span>
            </div>
            <div className="flex items-center gap-4">
              <div className="hidden md:flex flex-col items-end mr-2">
                <span className="text-sm font-medium text-slate-900">{currentUser.name}</span>
                <span className="text-xs text-slate-500">{currentUser.role === UserRole.ADMIN ? 'Administrador' : currentUser.role === UserRole.PATIENT ? `C.I: ${currentUser.cedula}` : `Dr. ${currentUser.specialty}`}</span>
              </div>
              <img src={currentUser.avatarUrl} alt="Avatar" className="h-10 w-10 rounded-full border border-slate-200" />
              <button 
                onClick={handleLogout}
                className="text-slate-500 hover:text-red-600 transition-colors ml-2" title="Salir"
              >
                <i className="fas fa-sign-out-alt text-lg"></i>
              </button>
            </div>
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        
        {/* ================= ADMIN DASHBOARD ================= */}
        {currentUser.role === UserRole.ADMIN && (
           <div className="animate-fade-in space-y-8">
              <div className="flex justify-between items-center">
                 <div>
                    <h2 className="text-2xl font-bold text-slate-800">Panel de Control & Ingresos</h2>
                    <p className="text-sm text-slate-500">Bienvenido al centro de mando de TELEMED.</p>
                 </div>
                 <div className="flex gap-3">
                    <button onClick={handleDownloadReport} className="bg-slate-800 text-white px-4 py-2 rounded-lg text-sm font-bold hover:bg-slate-700 transition flex items-center gap-2">
                        <i className="fas fa-file-csv"></i> Descargar Reporte Mensual
                    </button>
                    <span className="bg-green-100 text-green-700 px-3 py-2 rounded-lg text-xs font-bold border border-green-200 flex items-center"><i className="fas fa-circle text-[8px] mr-2 animate-pulse"></i>SISTEMA ACTIVO</span>
                 </div>
              </div>

              {/* Financial Logic Calculations */}
              {(() => {
                const totalGrossConsultations = appointments.reduce((sum, app) => sum + app.price, 0);
                const platformCommission = totalGrossConsultations * 0.20; // 20%
                const doctorPayouts = totalGrossConsultations * 0.80; // 80%
                // Pharmacy Logic: Commission $0.80 ONLY if prescription price > $5.00
                const pharmacyCommissions = appointments.reduce((sum, app) => {
                  if (app.prescription?.pharmacySent && (app.prescription.price || 0) > 5) {
                    return sum + 0.80;
                  }
                  return sum;
                }, 0);
                
                // For Pharmacy Sales volume (total money to pharmacy), we sum the prescription prices
                const totalPharmacySales = appointments.reduce((sum, app) => sum + (app.prescription?.price || 0), 0);

                const licenseFee = 3000;
                const totalNetIncome = platformCommission + pharmacyCommissions + licenseFee;

                return (
                  <>
                    {/* KPI Stats Cards */}
                    <div className="grid md:grid-cols-4 gap-6">
                       {/* NET REVENUE (Platform) */}
                       <div className="bg-white p-6 rounded-xl shadow-sm border-l-4 border-medical-600">
                          <div className="flex justify-between items-start mb-2">
                             <div>
                                <p className="text-slate-500 text-[10px] uppercase font-bold tracking-wider">Ingresos Netos Plataforma</p>
                                <h3 className="text-2xl font-bold text-slate-800 mt-1">${totalNetIncome.toFixed(2)}</h3>
                             </div>
                             <div className="p-2 bg-medical-50 rounded-lg text-medical-600"><i className="fas fa-wallet"></i></div>
                          </div>
                          <p className="text-[10px] text-slate-400">Incluye 20% Comisión + Licencia + Farmacia</p>
                       </div>

                       {/* DOCTOR PAYOUTS */}
                       <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100">
                          <div className="flex justify-between items-start mb-2">
                             <div>
                                <p className="text-slate-500 text-[10px] uppercase font-bold tracking-wider">Pagos a Médicos (80%)</p>
                                <h3 className="text-2xl font-bold text-slate-800 mt-1">${doctorPayouts.toFixed(2)}</h3>
                             </div>
                             <div className="p-2 bg-orange-100 rounded-lg text-orange-600"><i className="fas fa-hand-holding-usd"></i></div>
                          </div>
                          <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden mt-2">
                             <div className="bg-orange-400 h-full w-[80%]"></div>
                          </div>
                       </div>

                       {/* LICENSE REVENUE */}
                       <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100">
                          <div className="flex justify-between items-start mb-2">
                             <div>
                                <p className="text-slate-500 text-[10px] uppercase font-bold tracking-wider">Ingreso Licencia Anual</p>
                                <h3 className="text-2xl font-bold text-slate-800 mt-1">$3,000.00</h3>
                             </div>
                             <div className="p-2 bg-purple-100 rounded-lg text-purple-600"><i className="fas fa-certificate"></i></div>
                          </div>
                          <p className="text-[10px] text-green-600 font-bold"><i className="fas fa-check mr-1"></i>Pagado (Nov 2025)</p>
                       </div>

                       {/* PHARMACY COMMISSION */}
                       <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100">
                          <div className="flex justify-between items-start mb-2">
                             <div>
                                <p className="text-slate-500 text-[10px] uppercase font-bold tracking-wider">Ganancia Recetas ($0.80)</p>
                                <h3 className="text-2xl font-bold text-slate-800 mt-1">${pharmacyCommissions.toFixed(2)}</h3>
                             </div>
                             <div className="p-2 bg-green-100 rounded-lg text-green-600"><i className="fas fa-pills"></i></div>
                          </div>
                          <p className="text-[10px] text-slate-400">Ventas Totales Farmacia: ${totalPharmacySales.toFixed(2)}</p>
                       </div>
                    </div>

                    {/* EMAILJS CONFIGURATION SECTION (NEW) */}
                    <div className="bg-slate-800 text-white p-6 rounded-2xl shadow-lg">
                      <h3 className="font-bold mb-4 flex items-center gap-2"><i className="fas fa-cogs"></i> Configuración del Sistema (EmailJS)</h3>
                      <div className="grid md:grid-cols-2 gap-8">
                         <div>
                            <p className="text-xs text-slate-300 mb-4">
                              Para activar el envío real de correos, regístrese gratis en <a href="https://www.emailjs.com/" target="_blank" className="text-medical-300 underline">EmailJS</a>, cree un servicio y un template, y pegue sus credenciales aquí.
                            </p>
                            <div className="bg-slate-900 p-4 rounded-lg text-xs font-mono text-slate-400 space-y-1">
                               <p className="font-bold text-slate-200 mb-2">Variables para tu Template:</p>
                               <p>&#123;&#123;to_name&#125;&#125; <span className="opacity-50">- Nombre Paciente</span></p>
                               <p>&#123;&#123;to_email&#125;&#125; <span className="opacity-50">- Email Paciente</span></p>
                               <p>&#123;&#123;doctor_name&#125;&#125; <span className="opacity-50">- Nombre Médico</span></p>
                               <p>&#123;&#123;date&#125;&#125; <span className="opacity-50">- Fecha Cita</span></p>
                               <p>&#123;&#123;time&#125;&#125; <span className="opacity-50">- Hora</span></p>
                               <p>&#123;&#123;link&#125;&#125; <span className="opacity-50">- Link Teams</span></p>
                            </div>
                         </div>
                         <div className="space-y-3">
                            <div>
                               <label className="block text-xs font-bold mb-1">Service ID</label>
                               <input type="text" className="w-full bg-slate-700 border border-slate-600 rounded px-3 py-2 text-sm text-white focus:border-medical-400 outline-none" placeholder="service_xxxx" value={emailConfig.serviceId} onChange={e => setEmailConfig({...emailConfig, serviceId: e.target.value})} />
                            </div>
                            <div>
                               <label className="block text-xs font-bold mb-1">Template ID</label>
                               <input type="text" className="w-full bg-slate-700 border border-slate-600 rounded px-3 py-2 text-sm text-white focus:border-medical-400 outline-none" placeholder="template_xxxx" value={emailConfig.templateId} onChange={e => setEmailConfig({...emailConfig, templateId: e.target.value})} />
                            </div>
                            <div>
                               <label className="block text-xs font-bold mb-1">Public Key</label>
                               <input type="text" className="w-full bg-slate-700 border border-slate-600 rounded px-3 py-2 text-sm text-white focus:border-medical-400 outline-none" placeholder="public_key_xxxx" value={emailConfig.publicKey} onChange={e => setEmailConfig({...emailConfig, publicKey: e.target.value})} />
                            </div>
                            <button onClick={() => saveEmailConfig(emailConfig)} className="w-full bg-medical-600 hover:bg-medical-500 text-white font-bold py-2 rounded mt-2 transition">
                               Guardar y Activar Correos
                            </button>
                         </div>
                      </div>
                    </div>

                    {/* GRAPHS SECTION */}
                    <div className="grid md:grid-cols-2 gap-6">
                       {/* Revenue Distribution Chart */}
                       <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
                          <h3 className="font-bold text-slate-800 mb-6 flex items-center gap-2">
                             <i className="fas fa-chart-pie text-medical-600"></i> Distribución de Ingresos
                          </h3>
                          <RevenueChart 
                             platform={platformCommission + pharmacyCommissions} 
                             doctors={doctorPayouts} 
                             pharmacy={0.80} // Just visual representation of a slice, simulated
                          />
                       </div>

                       {/* Doctor Performance Chart */}
                       <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
                          <h3 className="font-bold text-slate-800 mb-6 flex items-center gap-2">
                             <i className="fas fa-chart-bar text-medical-600"></i> Rendimiento por Doctor (Citas)
                          </h3>
                          <DoctorPerformanceChart appointments={appointments} />
                       </div>
                    </div>

                    {/* License Control Table */}
                    <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
                       <div className="bg-slate-50 px-6 py-4 border-b border-slate-100 flex justify-between items-center">
                          <h3 className="font-bold text-slate-800"><i className="fas fa-hospital-alt mr-2 text-medical-600"></i>Control de Licencias Clínicas</h3>
                          <button className="text-xs text-medical-600 font-bold hover:underline">Ver Contrato</button>
                       </div>
                       <table className="w-full text-sm text-left">
                          <thead className="text-xs text-slate-500 uppercase bg-slate-50/50">
                             <tr>
                                <th className="px-6 py-3">Clínica</th>
                                <th className="px-6 py-3">Plan</th>
                                <th className="px-6 py-3">Fecha de Pago</th>
                                <th className="px-6 py-3">Vencimiento</th>
                                <th className="px-6 py-3">Estado</th>
                                <th className="px-6 py-3 text-right">Monto</th>
                             </tr>
                          </thead>
                          <tbody>
                             <tr className="border-b last:border-0 hover:bg-slate-50 transition">
                                <td className="px-6 py-4 font-medium text-slate-900">Clínica Sur Salud S.A.</td>
                                <td className="px-6 py-4 text-slate-500">Piloto Anual - Sur Quito</td>
                                <td className="px-6 py-4 text-slate-600">01/11/2025</td>
                                <td className="px-6 py-4 text-red-500 font-medium">01/11/2026</td>
                                <td className="px-6 py-4"><span className="bg-green-100 text-green-700 px-2 py-1 rounded text-xs font-bold">ACTIVO</span></td>
                                <td className="px-6 py-4 text-right font-bold text-slate-800">$3,000.00</td>
                             </tr>
                          </tbody>
                       </table>
                    </div>
                  </>
                );
              })()}

              {/* Recent Activity Table (Existing) */}
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
                  <h3 className="font-bold text-slate-800 mb-6">Actividad Reciente de Consultas</h3>
                  <div className="overflow-x-auto">
                      <table className="w-full text-sm text-left">
                          <thead className="text-xs text-slate-500 uppercase bg-slate-50">
                              <tr>
                                <th className="px-4 py-3">ID Cita</th>
                                <th className="px-4 py-3">Paciente</th>
                                <th className="px-4 py-3">Doctor</th>
                                <th className="px-4 py-3">Receta Farmacia</th>
                                <th className="px-4 py-3 text-right">Valor Consulta</th>
                                <th className="px-4 py-3 text-right text-medical-700">Comisión Total</th>
                              </tr>
                          </thead>
                          <tbody>
                              {appointments.length === 0 ? (
                                <tr><td colSpan={6} className="text-center py-4 text-slate-400">No hay actividad reciente</td></tr>
                              ) : (
                                appointments.slice(0, 5).map(app => {
                                   const hasCommissionablePrescription = app.prescription && (app.prescription.price || 0) > 5;
                                   const pharmComm = hasCommissionablePrescription ? 0.80 : 0;
                                   const consultComm = app.price * 0.20;
                                   
                                   return (
                                    <tr key={app.id} className="border-b last:border-0 hover:bg-slate-50">
                                      <td className="px-4 py-3 font-mono text-xs">{app.id.slice(-6)}</td>
                                      <td className="px-4 py-3 font-medium">{app.patientName}</td>
                                      <td className="px-4 py-3 text-slate-600">{app.doctorName}</td>
                                      <td className="px-4 py-3">
                                        {app.prescription 
                                          ? <span className="text-xs text-green-600 font-bold flex items-center gap-1"><i className="fas fa-check"></i> ${app.prescription.price?.toFixed(2)}</span> 
                                          : <span className="text-xs text-slate-400">-</span>
                                        }
                                      </td>
                                      <td className="px-4 py-3 font-bold text-right">${app.price}</td>
                                      <td className="px-4 py-3 font-bold text-right text-medical-700">+${(consultComm + pharmComm).toFixed(2)}</td>
                                    </tr>
                                   );
                                })
                              )}
                          </tbody>
                      </table>
                  </div>
              </div>
           </div>
        )}

        {/* ================= PATIENT DASHBOARD ================= */}
        {currentUser.role === UserRole.PATIENT && (
          <div className="space-y-12">
            
            {/* APPOINTMENT REMINDER BANNER */}
            {appointments.some(a => a.patientId === currentUser.id && a.status === AppointmentStatus.SCHEDULED) && (
               <AppointmentReminder appointment={appointments.find(a => a.patientId === currentUser.id && a.status === AppointmentStatus.SCHEDULED)!} />
            )}
            
            {/* 1. HERO BANNER */}
            <section className="relative bg-gradient-to-r from-medical-600 to-medical-800 rounded-3xl p-8 md:p-12 text-white overflow-hidden shadow-xl">
               <div className="relative z-10 max-w-2xl">
                 <h1 className="text-3xl md:text-5xl font-bold mb-4">Bienvenido, {currentUser.name.split(' ')[0]}</h1>
                 <p className="text-lg text-medical-100 mb-8 leading-relaxed">
                   Tu salud es nuestra prioridad. Accede a consultas médicas de calidad desde la comodidad de tu hogar en el Sur de Quito. Conéctate con especialistas verificados al instante.
                 </p>
                 <div className="flex flex-wrap gap-4">
                   <button onClick={scrollToBooking} className="bg-white text-medical-700 px-8 py-3 rounded-full font-bold shadow-lg hover:bg-slate-100 transition transform hover:-translate-y-1">
                     <i className="fas fa-calendar-plus mr-2"></i>Agendar Cita Ahora
                   </button>
                   <button className="bg-medical-700/50 text-white border border-white/30 px-6 py-3 rounded-full font-medium hover:bg-medical-700 transition">
                     <i className="fas fa-info-circle mr-2"></i>Cómo funciona
                   </button>
                 </div>
               </div>
               {/* Decorative Background Elements */}
               <div className="absolute right-0 top-0 h-full w-1/2 bg-[url('https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?ixlib=rb-1.2.1&auto=format&fit=crop&w=1050&q=80')] bg-cover bg-center opacity-10 mix-blend-overlay"></div>
               <div className="absolute -bottom-10 -right-10 w-64 h-64 bg-medical-400 rounded-full opacity-30 blur-3xl"></div>
            </section>

            {/* 2. SERVICES SECTION */}
            <section>
               <h2 className="text-2xl font-bold text-slate-800 mb-6 text-center">Nuestros Servicios Médicos</h2>
               <div className="grid md:grid-cols-3 gap-6">
                  <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 hover:shadow-md transition text-center group">
                     <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4 text-blue-600 text-2xl group-hover:scale-110 transition"><i className="fas fa-stethoscope"></i></div>
                     <h3 className="font-bold text-lg mb-2 text-slate-800">Medicina General</h3>
                     <p className="text-sm text-slate-500">Atención primaria para diagnósticos comunes, control de salud y certificados médicos.</p>
                  </div>
                  <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 hover:shadow-md transition text-center group">
                     <div className="w-16 h-16 bg-purple-100 rounded-full flex items-center justify-center mx-auto mb-4 text-purple-600 text-2xl group-hover:scale-110 transition"><i className="fas fa-user-md"></i></div>
                     <h3 className="font-bold text-lg mb-2 text-slate-800">Especialidades</h3>
                     <p className="text-sm text-slate-500">Pediatría, Cardiología y más, rotando para ofrecerte la mejor atención especializada.</p>
                  </div>
                  <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 hover:shadow-md transition text-center group">
                     <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4 text-green-600 text-2xl group-hover:scale-110 transition"><i className="fas fa-file-prescription"></i></div>
                     <h3 className="font-bold text-lg mb-2 text-slate-800">Receta Electrónica</h3>
                     <p className="text-sm text-slate-500">Enviamos tu receta directamente a nuestras farmacias aliadas para tu comodidad.</p>
                  </div>
               </div>
            </section>

            {/* 3. ABOUT / TRUST SECTION */}
            <section className="bg-slate-100 rounded-2xl p-8 border border-slate-200">
               <div className="flex flex-col md:flex-row items-center gap-8">
                 <div className="md:w-1/2">
                    <h2 className="text-2xl font-bold text-slate-800 mb-4">Sobre TELEMED</h2>
                    <p className="text-slate-600 mb-4 leading-relaxed">
                      Somos una iniciativa piloto diseñada específicamente para el Sur de Quito, conectando a pacientes con clínicas locales de prestigio. Nuestra plataforma cumple rigurosamente con las normativas del MSP y la Ley de Protección de Datos Personales del Ecuador.
                    </p>
                    <ul className="space-y-2">
                      <li className="flex items-center gap-2 text-sm text-slate-700"><i className="fas fa-check-circle text-green-500"></i> Pagos seguros interbancarios.</li>
                      <li className="flex items-center gap-2 text-sm text-slate-700"><i className="fas fa-check-circle text-green-500"></i> Videollamadas ilimitadas vía Microsoft Teams.</li>
                      <li className="flex items-center gap-2 text-sm text-slate-700"><i className="fas fa-check-circle text-green-500"></i> Historial clínico digital seguro.</li>
                    </ul>
                 </div>
                 <div className="md:w-1/2 grid grid-cols-2 gap-4">
                    <div className="bg-white p-4 rounded-lg shadow-sm text-center">
                       <h4 className="text-3xl font-bold text-medical-600 mb-1">24/7</h4>
                       <span className="text-xs text-slate-500 uppercase font-semibold">Disponibilidad</span>
                    </div>
                    <div className="bg-white p-4 rounded-lg shadow-sm text-center">
                       <h4 className="text-3xl font-bold text-medical-600 mb-1">+50</h4>
                       <span className="text-xs text-slate-500 uppercase font-semibold">Médicos Aliados</span>
                    </div>
                    <div className="bg-white p-4 rounded-lg shadow-sm text-center">
                       <h4 className="text-3xl font-bold text-medical-600 mb-1">100%</h4>
                       <span className="text-xs text-slate-500 uppercase font-semibold">Seguro</span>
                    </div>
                    <div className="bg-white p-4 rounded-lg shadow-sm text-center">
                       <h4 className="text-3xl font-bold text-medical-600 mb-1">Quito</h4>
                       <span className="text-xs text-slate-500 uppercase font-semibold">Cobertura Sur</span>
                    </div>
                 </div>
               </div>
            </section>

            {/* 4. MAIN ACTION AREA (BOOKING & HISTORY) */}
            <section id="booking-section" className="pt-4">
              <h2 className="text-2xl font-bold text-slate-800 mb-6 border-b pb-2">Gestión de Salud</h2>
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                
                {/* Left: Booking Wizard (Enhanced Wrapper) */}
                <div className="lg:col-span-2 space-y-6">
                  <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
                    <div className="bg-slate-900 px-6 py-4 flex justify-between items-center">
                      <h2 className="text-white font-semibold flex items-center gap-2"><i className="fas fa-calendar-alt"></i> Agendar Nueva Cita</h2>
                      <div className="flex space-x-2">
                        {[1, 2, 3, 4].map(step => (
                          <div key={step} className={`h-2 w-2 rounded-full ${bookingStep >= step ? 'bg-medical-400' : 'bg-slate-700'}`}></div>
                        ))}
                      </div>
                    </div>

                    <div className="p-6 md:p-8">
                      {/* Step 1: Type */}
                      {bookingStep === 1 && (
                        <div className="space-y-6 animate-fade-in">
                          <h3 className="text-xl font-bold text-slate-800">1. Elija el tipo de servicio</h3>
                          <div className="grid md:grid-cols-2 gap-4">
                            <div 
                              onClick={() => setSelectedType(AppointmentType.GENERAL)}
                              className={`cursor-pointer p-6 rounded-xl border-2 transition-all ${selectedType === AppointmentType.GENERAL ? 'border-medical-500 bg-medical-50 ring-1 ring-medical-500' : 'border-slate-200 hover:border-medical-300'}`}
                            >
                              <div className="flex justify-between items-start mb-4">
                                <div className="bg-blue-100 p-3 rounded-full text-blue-600"><i className="fas fa-stethoscope text-xl"></i></div>
                                <span className="font-bold text-2xl text-slate-800">$25</span>
                              </div>
                              <h4 className="font-bold text-lg mb-2">Consulta General</h4>
                              <p className="text-sm text-slate-600">Malestares comunes, gripe, dolor de estómago, chequeos.</p>
                            </div>
                            <div 
                              onClick={() => setSelectedType(AppointmentType.SPECIALIZED)}
                              className={`cursor-pointer p-6 rounded-xl border-2 transition-all ${selectedType === AppointmentType.SPECIALIZED ? 'border-purple-500 bg-purple-50 ring-1 ring-purple-500' : 'border-slate-200 hover:border-purple-300'}`}
                            >
                              <div className="flex justify-between items-start mb-4">
                                <div className="bg-purple-100 p-3 rounded-full text-purple-600"><i className="fas fa-user-md text-xl"></i></div>
                                <span className="font-bold text-2xl text-slate-800">$35</span>
                              </div>
                              <h4 className="font-bold text-lg mb-2">Especialidad</h4>
                              <p className="text-sm text-slate-600">Cardiología, Pediatría, etc. Según disponibilidad del médico de turno.</p>
                            </div>
                          </div>
                          <div className="flex justify-end">
                            <button onClick={() => setBookingStep(2)} className="bg-slate-900 text-white px-6 py-2 rounded-lg hover:bg-slate-800 transition">Siguiente <i className="fas fa-arrow-right ml-2"></i></button>
                          </div>
                        </div>
                      )}

                      {/* Step 2: Date & Symptoms */}
                      {bookingStep === 2 && (
                        <div className="space-y-6 animate-fade-in">
                          <h3 className="text-xl font-bold text-slate-800">2. Fecha y Síntomas</h3>
                          <div className="grid md:grid-cols-2 gap-6">
                            <div>
                              <label className="block text-sm font-medium text-slate-700 mb-2">Fecha</label>
                              <input type="date" className="w-full border border-slate-300 rounded-lg p-3 outline-none focus:ring-2 focus:ring-medical-500" onChange={(e) => setSelectedDate(e.target.value)} />
                            </div>
                            <div>
                              <label className="block text-sm font-medium text-slate-700 mb-2">Hora (Turnos disponibles)</label>
                              <select className="w-full border border-slate-300 rounded-lg p-3 outline-none focus:ring-2 focus:ring-medical-500" onChange={(e) => setSelectedTime(e.target.value)}>
                                <option value="">Seleccione hora...</option>
                                <option value="08:00">08:00 - {getDoctorForTime(8).name}</option>
                                <option value="10:00">10:00 - {getDoctorForTime(10).name}</option>
                                <option value="12:00">12:00 - {getDoctorForTime(12).name}</option>
                                <option value="14:00">14:00 - {getDoctorForTime(14).name}</option>
                                <option value="16:00">16:00 - {getDoctorForTime(16).name}</option>
                              </select>
                            </div>
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-slate-700 mb-2">Describa sus síntomas</label>
                            <textarea rows={3} className="w-full border border-slate-300 rounded-lg p-3 outline-none focus:ring-2 focus:ring-medical-500" placeholder="Ej: Tengo fiebre de 38 grados y..." value={symptoms} onChange={(e) => setSymptoms(e.target.value)}></textarea>
                          </div>
                          <div className="flex justify-between">
                            <button onClick={() => setBookingStep(1)} className="text-slate-500 font-medium">Atrás</button>
                            <button onClick={() => setBookingStep(3)} className="bg-slate-900 text-white px-6 py-2 rounded-lg hover:bg-slate-800 transition">Ir al Pago <i className="fas fa-credit-card ml-2"></i></button>
                          </div>
                        </div>
                      )}

                      {/* Step 3: Payment */}
                      {bookingStep === 3 && (
                        <div className="space-y-6 animate-fade-in">
                          <h3 className="text-xl font-bold text-slate-800">3. Pago Seguro</h3>
                          <div className="bg-yellow-50 border border-yellow-200 p-4 rounded-lg flex gap-3 text-sm text-yellow-800 mb-4">
                            <i className="fas fa-info-circle mt-1"></i>
                            <p>Realice la transferencia únicamente entre mismos bancos (Ej: Pichincha a Pichincha).</p>
                          </div>
                          <div className="grid md:grid-cols-2 gap-6">
                            <div>
                              <label className="block text-sm font-medium text-slate-700 mb-2">Su Banco (Origen)</label>
                              <select className="w-full border border-slate-300 rounded-lg p-3 outline-none focus:ring-2 focus:ring-medical-500" value={selectedBankOrigin} onChange={(e) => { const bank = e.target.value; setSelectedBankOrigin(bank); setSelectedBankDest(bank); }}>
                                <option value="">Seleccione su banco...</option>
                                {BANKS_LIST.map(b => <option key={b} value={b}>{b}</option>)}
                              </select>
                            </div>
                            <div>
                              <label className="block text-sm font-medium text-slate-700 mb-2">Cuenta Destino</label>
                               <div className={`w-full border rounded-lg p-3 flex items-center min-h-[50px] ${selectedBankOrigin ? 'bg-medical-50 border-medical-200 text-medical-900' : 'bg-slate-100 border-slate-200 text-slate-400'}`}>
                                    {selectedBankOrigin ? (
                                        <div className="flex flex-col">
                                            <div className="flex items-center gap-2"><i className="fas fa-university"></i><span className="font-bold text-sm">{selectedBankOrigin}</span></div>
                                            <span className="text-xs mt-1">Cta. Cte. 21004589XX - TELEMED SUR</span>
                                            <span className="text-[10px] text-medical-700">RUC: 1790000000001</span>
                                        </div>
                                    ) : <span className="text-sm italic">Seleccione banco de origen primero</span>}
                               </div>
                            </div>
                          </div>
                          <div className="flex justify-between items-center pt-4">
                            <button onClick={() => setBookingStep(2)} className="text-slate-500 font-medium">Atrás</button>
                            {isAnalyzing ? (
                              <button disabled className="bg-medical-400 text-white px-6 py-2 rounded-lg flex items-center gap-2 cursor-wait"><span className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full"></span> Procesando IA...</button>
                            ) : (
                              <button onClick={handleBookAppointment} className="bg-green-600 text-white px-8 py-2 rounded-lg hover:bg-green-700 transition shadow-lg font-semibold">Confirmar y Pagar</button>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Step 4: Success */}
                      {bookingStep === 4 && (
                        <div className="text-center py-8 animate-fade-in relative">
                          {/* Ticket Visual */}
                          <div className="bg-white border-2 border-dashed border-slate-200 p-6 rounded-xl max-w-sm mx-auto mb-6">
                              <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4 text-green-600 text-3xl"><i className="fas fa-check"></i></div>
                              <h3 className="text-xl font-bold text-slate-900 mb-1">¡Cita Confirmada!</h3>
                              <p className="text-xs text-slate-400 mb-4">COMPROBANTE ELECTRÓNICO</p>
                              
                              <div className="text-left space-y-2 text-sm border-t border-b border-slate-100 py-4 mb-4">
                                <div className="flex justify-between"><span className="text-slate-500">Paciente:</span> <span className="font-bold">{currentUser?.name}</span></div>
                                <div className="flex justify-between"><span className="text-slate-500">Fecha:</span> <span className="font-bold">{lastBookedAppt?.date}</span></div>
                                <div className="flex justify-between"><span className="text-slate-500">Hora:</span> <span className="font-bold">{lastBookedAppt?.timeSlot}</span></div>
                              </div>

                              <div className="space-y-2">
                                <div className="flex items-center gap-2 text-green-600 text-xs font-bold bg-green-50 p-2 rounded">
                                  <i className="fab fa-whatsapp text-lg"></i>
                                  <span>Notificación WhatsApp Enviada</span>
                                  <i className="fas fa-check-circle ml-auto"></i>
                                </div>
                                <div className="flex items-center gap-2 text-slate-600 text-xs font-bold bg-slate-50 p-2 rounded">
                                  <i className="fas fa-envelope text-lg"></i>
                                  <span>Respaldo Correo Enviado</span>
                                  <i className="fas fa-check-circle ml-auto"></i>
                                </div>
                              </div>
                          </div>

                          <div className="flex flex-col gap-3 justify-center items-center">
                            {/* DOWNLOAD REAL PDF BUTTON */}
                            {lastBookedAppt && (
                              <button 
                                onClick={() => generatePDFReceipt(lastBookedAppt)}
                                className="inline-flex items-center gap-2 bg-slate-800 text-white px-6 py-3 rounded-lg font-bold hover:bg-slate-700 transition shadow-md w-full max-w-sm justify-center"
                              >
                                <i className="fas fa-file-pdf"></i> Descargar Comprobante PDF
                              </button>
                            )}

                            {lastBookedAppt && (
                              <a 
                                href={getWhatsAppLink(lastBookedAppt)}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-2 bg-[#25D366] text-white px-6 py-3 rounded-lg font-bold hover:bg-[#128C7E] transition shadow-md w-full max-w-sm justify-center"
                              >
                                <i className="fab fa-whatsapp text-xl"></i> Abrir WhatsApp Web
                              </a>
                            )}
                          </div>
                          
                          <button onClick={() => setBookingStep(1)} className="text-medical-600 underline text-sm hover:text-medical-800 mt-6">Volver al Inicio</button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right: History & Prescriptions */}
                <div className="space-y-6">
                  <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
                    <h3 className="font-bold text-lg text-slate-800 mb-4 flex items-center gap-2"><i className="fas fa-history text-medical-600"></i> Historial de Citas</h3>
                    {appointments.filter(a => a.patientId === currentUser.id).length === 0 ? (
                      <div className="text-center py-8 bg-slate-50 rounded-lg border border-dashed border-slate-300">
                        <p className="text-slate-400 text-sm">Aún no tienes citas agendadas.</p>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {appointments.filter(a => a.patientId === currentUser.id).map(appt => (
                          <div key={appt.id} className="border border-slate-200 rounded-xl p-4 bg-slate-50 hover:bg-white transition shadow-sm">
                            <div className="flex justify-between items-start mb-2">
                              <span className={`text-xs font-bold px-2 py-1 rounded ${appt.type === AppointmentType.SPECIALIZED ? 'bg-purple-100 text-purple-700' : 'bg-blue-100 text-blue-700'}`}>{appt.type}</span>
                              <span className={`text-xs font-bold px-2 py-1 rounded ${appt.status === AppointmentStatus.COMPLETED ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>{appt.status}</span>
                            </div>
                            <div className="flex items-center gap-3 mb-3">
                               <div className="h-10 w-10 rounded-full bg-slate-200 overflow-hidden"><img src={`https://ui-avatars.com/api/?name=${appt.doctorName}`} alt="Dr" /></div>
                               <div>
                                 <p className="font-semibold text-sm text-slate-800">{appt.doctorName}</p>
                                 <p className="text-xs text-slate-500">{appt.date} • {appt.timeSlot}</p>
                               </div>
                            </div>
                            
                            {appt.status === AppointmentStatus.SCHEDULED && (
                              <button onClick={() => setShowVideoForId(appt.id)} className="w-full bg-[#464eb8] text-white py-2 rounded-lg text-sm font-medium hover:bg-[#3b429c] transition flex items-center justify-center gap-2"><i className="fab fa-microsoft"></i> Entrar a Teams</button>
                            )}
                            
                            {/* PRESCRIPTION DISPLAY FOR PATIENT */}
                            {appt.status === AppointmentStatus.COMPLETED && appt.prescription && (
                              <div className="mt-2 bg-white p-3 rounded border border-green-200 shadow-sm animate-fade-in">
                                 <div className="flex justify-between items-center mb-2 border-b border-green-100 pb-2">
                                    <p className="text-xs text-green-800 font-bold"><i className="fas fa-prescription mr-1"></i> RECETA MÉDICA</p>
                                    <span className="text-[10px] text-slate-400">{new Date(appt.prescription.dateIssued).toLocaleDateString()}</span>
                                 </div>
                                 <div className="text-xs text-slate-700 space-y-1">
                                    {appt.prescription.medications.map((med, idx) => (
                                        <div key={idx} className="flex justify-between">
                                            <span className="font-semibold">• {med.name}</span>
                                            <span className="text-slate-500">{med.dosage}</span>
                                        </div>
                                    ))}
                                 </div>
                                 <div className="mt-2 text-xs italic text-slate-500 bg-slate-50 p-1 rounded">"{appt.prescription.notes}"</div>
                                 
                                 {/* PHARMACY TRACKER */}
                                 {appt.prescription.pharmacySent && (
                                   <PharmacyTracker status={appt.prescription.deliveryStatus} />
                                 )}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* ================= DOCTOR DASHBOARD ================= */}
        {currentUser.role === UserRole.DOCTOR && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
             <div className="lg:col-span-2 space-y-6">
                <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
                   <h2 className="text-xl font-bold text-slate-800 mb-6 flex items-center gap-2"><i className="fas fa-calendar-check text-medical-600"></i> Agenda del Día</h2>
                   {appointments.length === 0 && (
                     <div className="text-center py-10 bg-slate-50 rounded-xl border border-dashed border-slate-300">
                       <i className="fas fa-user-clock text-4xl text-slate-300 mb-3"></i>
                       <p className="text-slate-500">No hay citas agendadas.</p>
                     </div>
                   )}
                   <div className="space-y-4">
                     {appointments.map(appt => (
                       <div key={appt.id} className="bg-white border border-slate-200 rounded-xl overflow-hidden hover:shadow-md transition">
                          <div className="bg-slate-50 p-4 border-b border-slate-100 flex justify-between items-center">
                             <div>
                               <h3 className="font-bold text-slate-800">{appt.patientName}</h3>
                               <p className="text-xs text-slate-500">ID: {appt.patientId}</p>
                             </div>
                             <div className="text-right">
                               <p className="font-bold text-medical-700 text-lg">{appt.timeSlot}</p>
                               <span className="text-xs font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-800">{appt.type}</span>
                             </div>
                          </div>
                          <div className="p-4">
                             <div className="mb-4 bg-medical-50 p-3 rounded-lg border border-medical-100">
                               <p className="text-xs font-bold text-medical-700 mb-1">SÍNTOMAS & ANÁLISIS IA:</p>
                               <p className="text-sm text-slate-700 whitespace-pre-line">{appt.symptoms}</p>
                             </div>
                             {appt.status === AppointmentStatus.SCHEDULED && !prescribingForId && (
                               <div className="flex gap-3">
                                 <button onClick={() => setShowVideoForId(appt.id)} className="flex-1 bg-[#464eb8] text-white py-2 rounded-lg font-medium hover:bg-[#3b429c] transition flex items-center justify-center gap-2"><i className="fas fa-video"></i> Llamar</button>
                                 <button onClick={() => setPrescribingForId(appt.id)} className="flex-1 bg-emerald-600 text-white py-2 rounded-lg font-medium hover:bg-emerald-700 transition flex items-center justify-center gap-2"><i className="fas fa-prescription"></i> Recetar</button>
                               </div>
                             )}
                             {/* DASHBOARD PRESCRIPTION FORM (Fallback) */}
                             {prescribingForId === appt.id && (
                               <div className="mt-4 animate-fade-in border-t pt-4">
                                 <h4 className="font-bold text-slate-800 mb-3">Nueva Receta Digital</h4>
                                 <div className="grid grid-cols-2 gap-4 mb-3">
                                   <input type="text" placeholder="Medicamento" className="border p-2 rounded" value={prescriptionMed} onChange={(e) => setPrescriptionMed(e.target.value)} />
                                   <input type="text" placeholder="Dosis" className="border p-2 rounded" value={prescriptionDose} onChange={(e) => setPrescriptionDose(e.target.value)} />
                                 </div>
                                 <div className="mb-3">
                                    <input type="number" placeholder="Precio Estimado ($)" className="w-full border p-2 rounded" value={prescriptionPrice} onChange={(e) => setPrescriptionPrice(e.target.value)} />
                                 </div>
                                 <textarea placeholder="Indicaciones..." className="w-full border p-2 rounded mb-3" rows={2} value={prescriptionNotes} onChange={(e) => setPrescriptionNotes(e.target.value)}></textarea>
                                 <div className="flex justify-end gap-2">
                                    <button onClick={() => setPrescribingForId(null)} className="text-slate-500 px-4 py-2">Cancelar</button>
                                    <button onClick={() => handleCreatePrescription(appt.id)} className="bg-emerald-600 text-white px-4 py-2 rounded hover:bg-emerald-700">Enviar <i className="fas fa-paper-plane ml-1"></i></button>
                                 </div>
                               </div>
                             )}
                             {appt.status === AppointmentStatus.COMPLETED && (
                               <div className="bg-green-50 p-3 rounded text-center border border-green-200"><p className="text-green-800 font-semibold"><i className="fas fa-check-circle mr-2"></i>Finalizada</p></div>
                             )}
                          </div>
                       </div>
                     ))}
                   </div>
                </div>
             </div>
             <div className="space-y-6">
                <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
                   <h3 className="font-bold text-slate-800 mb-4">Credenciales</h3>
                   <div className="space-y-3 text-sm">
                      <div><span className="text-slate-500 block">Especialidad</span><span className="font-medium">{currentUser.specialty}</span></div>
                      <div><span className="text-slate-500 block">Código SENESCYT</span><span className="font-medium">{currentUser.senescytCode}</span></div>
                      <div><span className="text-slate-500 block">Estado MSP</span><span className="text-green-600 font-bold"><i className="fas fa-check-circle"></i> Verificado</span></div>
                   </div>
                </div>
             </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;