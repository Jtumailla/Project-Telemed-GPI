import React, { useState, useEffect, useRef } from 'react';
import { Appointment, UserRole } from '../types';

interface VideoRoomProps {
  appointment: Appointment;
  onEndCall: () => void;
  userRole: UserRole;
  onPrescribe: (data: { med: string; dose: string; notes: string; price: number }) => void;
}

interface ChatMessage {
  id: string;
  sender: string;
  text: string;
  isBot: boolean;
  isSystem?: boolean;
  timestamp: string;
  actionRequired?: boolean; // For the "Confirmar Compra" button
}

export const VideoRoom: React.FC<VideoRoomProps> = ({ appointment, onEndCall, userRole, onPrescribe }) => {
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [elapsed, setElapsed] = useState(0);
  
  // Chat State
  const [showChat, setShowChat] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Doctor Prescription Modal State
  const [showPrescribeModal, setShowPrescribeModal] = useState(false);
  const [pMed, setPMed] = useState('');
  const [pDose, setPDose] = useState('');
  const [pNotes, setPNotes] = useState('');
  const [pPrice, setPPrice] = useState('');

  useEffect(() => {
    const timer = setInterval(() => setElapsed(e => e + 1), 1000);
    // Initial Welcome Message
    setMessages([{
      id: 'init', sender: 'Teams Bot', text: 'La grabación ha iniciado. Esta consulta es monitoreada por TELEMED.', 
      isBot: true, isSystem: true, timestamp: new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})
    }]);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, showChat]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleSendMessage = () => {
    if (!inputText.trim()) return;
    const newMsg: ChatMessage = {
      id: Date.now().toString(),
      sender: userRole === UserRole.DOCTOR ? appointment.doctorName : appointment.patientName,
      text: inputText,
      isBot: false,
      timestamp: new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})
    };
    setMessages(prev => [...prev, newMsg]);
    setInputText('');
  };

  const handleDoctorSubmitPrescription = () => {
    if (!pMed || !pDose || !pPrice) {
      alert("Complete los campos obligatorios");
      return;
    }
    
    // 1. Add Message from Doctor (Hidden logic or explicit)
    // 2. Add BOT Message asking for confirmation
    const priceVal = parseFloat(pPrice);
    
    const botMsg: ChatMessage = {
      id: Date.now().toString(),
      sender: 'Farmacia Aliada Bot',
      text: `Se ha generado una receta por: ${pMed}. Valor estimado: $${priceVal.toFixed(2)}. ¿Desea confirmar el envío a domicilio?`,
      isBot: true,
      timestamp: new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}),
      actionRequired: true
    };

    setMessages(prev => [...prev, botMsg]);
    setShowPrescribeModal(false);
    setShowChat(true); // Auto open chat
  };

  const handlePatientConfirm = (msgId: string) => {
    // Execute the actual prescription save
    onPrescribe({
      med: pMed,
      dose: pDose,
      notes: pNotes,
      price: parseFloat(pPrice)
    });

    // Remove action button from old message (visually) and add success message
    setMessages(prev => prev.map(m => m.id === msgId ? { ...m, actionRequired: false } : m));
    
    setMessages(prev => [...prev, {
      id: Date.now().toString(),
      sender: 'Farmacia Aliada Bot',
      text: '¡Confirmado! Su pedido está siendo procesado y un motorizado ha sido notificado.',
      isBot: true,
      timestamp: new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})
    }]);
  };

  return (
    <div className="fixed inset-0 bg-slate-900 z-50 flex flex-col h-full w-full font-sans">
      
      {/* Header */}
      <div className="bg-[#2d3246] p-3 flex justify-between items-center text-white shadow-md h-14 shrink-0">
        <div className="flex items-center gap-3">
          <div className="bg-[#464eb8] h-8 w-8 flex items-center justify-center rounded text-white font-bold">
            T
          </div>
          <div>
            <h2 className="font-semibold text-sm leading-tight">{appointment.type === 'GENERAL' ? 'Consulta General' : 'Especialidad'}</h2>
            <div className="flex items-center gap-2">
               <span className="h-2 w-2 bg-red-500 rounded-full animate-pulse"></span>
               <p className="text-xs text-slate-300">{formatTime(elapsed)}</p>
            </div>
          </div>
        </div>
        <div className="flex gap-2">
            <button className="p-2 hover:bg-white/10 rounded"><i className="fas fa-user-plus"></i></button>
            <button className="p-2 hover:bg-white/10 rounded"><i className="fas fa-ellipsis-h"></i></button>
        </div>
      </div>

      {/* Main Content Area (Video + Sidebar) */}
      <div className="flex-1 flex overflow-hidden relative">
        
        {/* Videos Container */}
        <div className={`flex-1 relative bg-black flex items-center justify-center transition-all duration-300 ${showChat ? 'mr-0' : ''}`}>
           {/* Grid Layout for Videos */}
           <div className="w-full h-full p-4 grid grid-cols-1 md:grid-cols-2 gap-4 items-center justify-center">
              {/* Remote User */}
              <div className="relative aspect-video bg-slate-800 rounded-lg overflow-hidden shadow-lg border border-slate-700 w-full max-w-2xl mx-auto">
                 <img 
                   src={userRole === UserRole.PATIENT 
                     ? `https://ui-avatars.com/api/?name=${appointment.doctorName}&background=0ea5e9&color=fff&size=512` // Fallback if no image
                     : `https://ui-avatars.com/api/?name=${appointment.patientName}&background=random&size=512`
                   }
                   alt="Remote" 
                   className="w-full h-full object-cover"
                 />
                 {/* Simulate a real video feed with an image overlay */}
                 <img 
                    src={userRole === UserRole.PATIENT 
                     ? "https://images.unsplash.com/photo-1559839734-2b71ea860632?auto=format&fit=crop&w=800&q=80" 
                     : "https://images.unsplash.com/photo-1537368910025-bc005caeb1d5?auto=format&fit=crop&w=800&q=80"}
                    className="absolute inset-0 w-full h-full object-cover opacity-100"
                    alt="Real Person"
                 />
                 <div className="absolute bottom-4 left-4 text-white text-shadow bg-black/40 px-2 py-1 rounded text-sm font-medium">
                   {userRole === UserRole.PATIENT ? appointment.doctorName : appointment.patientName}
                 </div>
                 {/* Mic Status Icon */}
                 <div className="absolute top-4 right-4 bg-black/50 p-1 rounded-full">
                    <i className="fas fa-microphone text-white text-xs"></i>
                 </div>
              </div>

              {/* Local User (Self) - Displayed side-by-side or PIP depending on space */}
              <div className="relative aspect-video bg-slate-800 rounded-lg overflow-hidden shadow-lg border border-slate-700 w-full max-w-2xl mx-auto">
                 {camOn ? (
                    <img 
                      src={userRole === UserRole.PATIENT 
                        ? "https://images.unsplash.com/photo-1537368910025-bc005caeb1d5?auto=format&fit=crop&w=800&q=80" 
                        : "https://images.unsplash.com/photo-1559839734-2b71ea860632?auto=format&fit=crop&w=800&q=80"}
                      className="w-full h-full object-cover transform scale-x-[-1]" 
                      alt="Me"
                    />
                 ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-slate-500 bg-slate-800">
                       <div className="h-20 w-20 rounded-full bg-slate-700 flex items-center justify-center mb-2">
                          <span className="text-2xl text-white font-bold">{userRole === UserRole.PATIENT ? appointment.patientName.charAt(0) : appointment.doctorName.charAt(0)}</span>
                       </div>
                       <p>Cámara desactivada</p>
                    </div>
                 )}
                 <div className="absolute bottom-4 left-4 text-white text-shadow bg-black/40 px-2 py-1 rounded text-sm font-medium">
                   Tú
                 </div>
                  {!micOn && (
                    <div className="absolute top-4 right-4 bg-red-600 p-1.5 rounded-full">
                        <i className="fas fa-microphone-slash text-white text-xs"></i>
                    </div>
                  )}
              </div>
           </div>
        </div>

        {/* CHAT SIDEBAR */}
        {showChat && (
          <div className="w-80 bg-white border-l border-slate-200 flex flex-col shadow-xl animate-slide-in-right">
             <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                <h3 className="font-bold text-slate-700">Chat de la reunión</h3>
                <button onClick={() => setShowChat(false)} className="text-slate-400 hover:text-slate-600"><i className="fas fa-times"></i></button>
             </div>
             
             <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-[#f5f7f9]">
                {messages.map((msg) => (
                  <div key={msg.id} className={`flex flex-col ${msg.sender === (userRole === UserRole.DOCTOR ? appointment.doctorName : appointment.patientName) ? 'items-end' : 'items-start'}`}>
                      <div className="flex items-end gap-2 max-w-[90%]">
                         {msg.isBot && <div className="w-6 h-6 rounded-full bg-medical-100 flex items-center justify-center text-medical-600 text-xs border border-medical-200"><i className="fas fa-robot"></i></div>}
                         
                         <div className={`p-3 rounded-lg text-sm shadow-sm ${
                           msg.isSystem ? 'bg-slate-200 text-slate-600 w-full text-center italic' :
                           msg.isBot ? 'bg-white border border-medical-200 text-slate-700' :
                           msg.sender === (userRole === UserRole.DOCTOR ? appointment.doctorName : appointment.patientName) 
                             ? 'bg-[#e0e7ff] text-slate-800 rounded-br-none' 
                             : 'bg-white text-slate-800 border border-slate-200 rounded-bl-none'
                         }`}>
                            {!msg.isSystem && <p className="text-[10px] font-bold opacity-70 mb-1">{msg.sender}</p>}
                            <p>{msg.text}</p>
                            
                            {/* ACTION BUTTON FOR PATIENT */}
                            {msg.actionRequired && userRole === UserRole.PATIENT && (
                               <button 
                                 onClick={() => handlePatientConfirm(msg.id)}
                                 className="mt-3 w-full bg-green-600 text-white py-1.5 rounded text-xs font-bold hover:bg-green-700 transition"
                               >
                                 SÍ, CONFIRMAR ENVÍO
                               </button>
                            )}
                             {msg.actionRequired && userRole === UserRole.DOCTOR && (
                               <p className="mt-2 text-[10px] text-slate-400 italic">Esperando confirmación del paciente...</p>
                            )}
                         </div>
                      </div>
                      <span className="text-[10px] text-slate-400 mt-1 px-1">{msg.timestamp}</span>
                  </div>
                ))}
                <div ref={chatEndRef}></div>
             </div>

             <div className="p-3 bg-white border-t border-slate-200">
                <div className="relative">
                   <input 
                     type="text" 
                     className="w-full bg-slate-100 border-0 rounded-full px-4 py-2 text-sm focus:ring-2 focus:ring-medical-400 outline-none pr-10"
                     placeholder="Escribe un mensaje..."
                     value={inputText}
                     onChange={(e) => setInputText(e.target.value)}
                     onKeyPress={(e) => e.key === 'Enter' && handleSendMessage()}
                   />
                   <button onClick={handleSendMessage} className="absolute right-2 top-1/2 -translate-y-1/2 text-medical-600 hover:text-medical-800">
                      <i className="fas fa-paper-plane"></i>
                   </button>
                </div>
             </div>
          </div>
        )}

      </div>

      {/* Footer Controls */}
      <div className="bg-[#2d3246] p-4 flex justify-center items-center gap-6 shadow-inner shrink-0 relative z-20">
        <button 
          onClick={() => setCamOn(!camOn)}
          className={`p-3 rounded-full transition-colors ${camOn ? 'bg-slate-600 text-white hover:bg-slate-500' : 'bg-slate-700 text-slate-400 relative'}`}
          title="Cámara"
        >
          <i className={`fas ${camOn ? 'fa-video' : 'fa-video-slash'}`}></i>
          {!camOn && <div className="absolute inset-0 flex items-center justify-center"><div className="w-8 h-[2px] bg-slate-400 rotate-45"></div></div>}
        </button>
        
        <button 
          onClick={() => setMicOn(!micOn)}
          className={`p-3 rounded-full transition-colors ${micOn ? 'bg-slate-600 text-white hover:bg-slate-500' : 'bg-slate-700 text-slate-400'}`}
          title="Micrófono"
        >
          <i className={`fas ${micOn ? 'fa-microphone' : 'fa-microphone-slash'}`}></i>
        </button>

        {/* DOCTOR EXCLUSIVE: PRESCRIPTION BUTTON */}
        {userRole === UserRole.DOCTOR && (
           <button 
             onClick={() => setShowPrescribeModal(true)}
             className="p-3 px-6 rounded-full bg-emerald-600 text-white hover:bg-emerald-500 font-bold flex items-center gap-2 animate-pulse"
             title="Generar Receta"
           >
             <i className="fas fa-file-prescription"></i>
             <span className="hidden md:inline">Recetar</span>
           </button>
        )}
        
        <button 
          onClick={() => setShowChat(!showChat)}
          className={`p-3 rounded-full transition-colors relative ${showChat ? 'bg-[#464eb8] text-white' : 'bg-slate-600 text-white hover:bg-slate-500'}`}
          title="Chat"
        >
           <i className="fas fa-comment-alt"></i>
           {messages.length > 1 && !showChat && <span className="absolute top-0 right-0 h-3 w-3 bg-red-500 rounded-full border-2 border-[#2d3246]"></span>}
        </button>

        <button 
          onClick={onEndCall}
          className="p-3 px-6 rounded-full bg-red-600 text-white hover:bg-red-700 font-bold ml-4"
        >
          <i className="fas fa-phone-slash mr-2"></i>Salir
        </button>
      </div>

      {/* DOCTOR PRESCRIPTION MODAL */}
      {showPrescribeModal && (
        <div className="absolute inset-0 bg-black/70 z-[60] flex items-center justify-center p-4">
           <div className="bg-white rounded-xl shadow-2xl w-full max-w-md overflow-hidden animate-scale-in">
              <div className="bg-emerald-600 p-4 flex justify-between items-center text-white">
                 <h3 className="font-bold flex items-center gap-2"><i className="fas fa-pills"></i> Nueva Receta</h3>
                 <button onClick={() => setShowPrescribeModal(false)} className="hover:text-emerald-100"><i className="fas fa-times"></i></button>
              </div>
              <div className="p-6 space-y-4">
                 <div>
                    <label className="block text-sm font-bold text-slate-700 mb-1">Medicamentos</label>
                    <input autoFocus type="text" className="w-full border rounded p-2 text-sm" placeholder="Ej: Paracetamol 500mg, Ibuprofeno..." value={pMed} onChange={e => setPMed(e.target.value)} />
                 </div>
                 <div className="grid grid-cols-2 gap-4">
                    <div>
                       <label className="block text-sm font-bold text-slate-700 mb-1">Dosis / Frecuencia</label>
                       <input type="text" className="w-full border rounded p-2 text-sm" placeholder="Ej: Cada 8 horas" value={pDose} onChange={e => setPDose(e.target.value)} />
                    </div>
                    <div>
                       <label className="block text-sm font-bold text-slate-700 mb-1">Precio Total ($)</label>
                       <div className="relative">
                          <span className="absolute left-3 top-2 text-slate-400">$</span>
                          <input type="number" step="0.01" className="w-full border rounded p-2 pl-6 text-sm" placeholder="0.00" value={pPrice} onChange={e => setPPrice(e.target.value)} />
                       </div>
                    </div>
                 </div>
                 <div>
                    <label className="block text-sm font-bold text-slate-700 mb-1">Indicaciones Adicionales</label>
                    <textarea rows={3} className="w-full border rounded p-2 text-sm" placeholder="Tomar con alimentos..." value={pNotes} onChange={e => setPNotes(e.target.value)}></textarea>
                 </div>
                 <div className="bg-blue-50 p-3 rounded text-xs text-blue-700 flex gap-2">
                    <i className="fas fa-info-circle mt-0.5"></i>
                    <p>Al hacer clic en "Generar", se enviará una notificación al chat para que el paciente confirme la compra en Farmacia Aliada.</p>
                 </div>
                 <button onClick={handleDoctorSubmitPrescription} className="w-full bg-slate-900 text-white py-3 rounded-lg font-bold hover:bg-slate-800 shadow-lg">
                    Generar y Enviar al Chat
                 </button>
              </div>
           </div>
        </div>
      )}
    </div>
  );
};