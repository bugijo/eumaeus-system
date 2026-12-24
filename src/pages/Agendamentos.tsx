
import { useAuthStore } from '@/stores/authStore';
import { canWriteClinical } from '@/lib/access';
import React, { useState, useEffect, useMemo } from 'react';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import interactionPlugin from '@fullcalendar/interaction';
import ptBrLocale from '@fullcalendar/core/locales/pt-br';
import { useAppointments } from '../api/appointmentApi';
import { useUpdateAppointmentStatus } from '../api/medicalRecordApi';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import { AppointmentFormModal } from '../components/forms/AppointmentForm';
import { Button } from '../components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { LegacyMedicalRecordForm } from '../components/forms/MedicalRecordForm';
import { combineAppointmentDateTime } from '../lib/utils';
import { useAssignSpecialist, useConfirmSpecialistAssignment, useSpecialists } from '../api/specialistApi';
import { formatBRL } from '@/lib/money';
import '../styles/calendar.css';

export default function Agendamentos() {
  const clinicalWriter = canWriteClinical(useAuthStore((state) => state.user?.role));
  const { data: appointments = [], isLoading, isError } = useAppointments();
  

  
  // States para controlar o modal de edição/criação
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [selectedAppointment, setSelectedAppointment] = useState(null);
  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);
  const [isMedicalRecordModalOpen, setIsMedicalRecordModalOpen] = useState(false);
  const [selectedSpecialistId, setSelectedSpecialistId] = useState('');
  const [assignmentId, setAssignmentId] = useState<number | null>(null);
  
  const updateStatus = useUpdateAppointmentStatus();
  const { data: specialists = [] } = useSpecialists();
  const assignSpecialist = useAssignSpecialist();
  const confirmSpecialist = useConfirmSpecialistAssignment();

  // Formata os dados para o formato que o FullCalendar entende
  const calendarEvents = useMemo(() => {
    if (!appointments?.length) return [];
    
    const events = appointments.flatMap(apt => {
      // Mapeia o status do backend para as classes CSS
      const statusMap = {
        'SCHEDULED': 'scheduled',
        'CONFIRMED': 'confirmed', 
        'ARRIVED': 'arrived',
        'IN_PROGRESS': 'in-progress',
        'READY': 'ready',
        'COMPLETED': 'completed',
        'CANCELLED': 'cancelled',
        'Agendado': 'scheduled',
        'Confirmado': 'confirmed',
        'Concluído': 'completed',
        'Cancelado': 'cancelled'
      };
      
      const cssStatus = statusMap[apt.status] || 'scheduled';
      const start = combineAppointmentDateTime(apt.date || apt.appointmentDate, apt.time);
      if (!start) return [];
      
      const event = {
        id: apt.id.toString(),
        title: `${apt.serviceType ?? 'Atendimento'} · ${apt.pet?.name ?? `pet nº ${apt.petId}`}`,
        start,
        className: `event-${cssStatus}`,
        extendedProps: {
          petId: apt.petId,
          tutorId: apt.tutorId,
          serviceType: apt.serviceType,
          status: apt.status,
          originalAppointment: apt
        }
      };
      

      
      return [event];
    });
    
    return events;
  }, [appointments]);

  const handleDateClick = (arg) => {
    // Lógica para abrir o modal de CRIAÇÃO de agendamento
    setSelectedEvent(null);
    setIsModalOpen(true);
  };

  const handleEventClick = (arg) => {
    // Lógica para abrir o modal de ações do agendamento
    setSelectedAppointment(arg.event.extendedProps.originalAppointment);
    setIsStatusModalOpen(true);
  };
  
  const handleStatusUpdate = (status) => {
    if (!selectedAppointment) return;
    
    updateStatus.mutate(
      { appointmentId: selectedAppointment.id, status },
      {
        onSuccess: () => {
          // Este código SÓ roda DEPOIS que a API respondeu
          // e a invalidação padrão do hook já foi disparada.
          setIsStatusModalOpen(false);
          setSelectedAppointment(null);
        },
      }
    );
  };
  
  const handleEditAppointment = () => {
    setSelectedEvent(selectedAppointment);
    setIsStatusModalOpen(false);
    setIsModalOpen(true);
  };
  
  const handleCreateMedicalRecord = () => {
    setIsStatusModalOpen(false);
    setIsMedicalRecordModalOpen(true);
  };
  
  const handleMedicalRecordSuccess = () => {
    setIsMedicalRecordModalOpen(false);
    setSelectedAppointment(null);
    // Atualizar status para COMPLETED automaticamente
    if (selectedAppointment) {
      handleStatusUpdate('COMPLETED');
    }
  };

  const handleNewAppointment = () => {
    setSelectedEvent(null);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setSelectedEvent(null);
  };

  const handleSuccess = () => {
    // Recarregar dados após sucesso
    handleCloseModal();
  };

  if (isLoading) {
    return <div className="flex justify-center items-center h-full"><LoadingSpinner /></div>;
  }

  if (isError) {
    return <div className="text-red-500 text-center">Erro ao carregar os agendamentos.</div>;
  }

  return (
    <div className="!bg-background p-6 rounded-xl">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground mb-2">Agenda de Atendimentos</h1>
          <p className="text-muted-foreground">Gerencie consultas e acompanhe a agenda da clínica</p>
        </div>
        <button
          onClick={handleNewAppointment}
          data-cy="btn-novo-agendamento"
          className="bg-primary text-primary-foreground font-bold py-2 px-4 rounded-lg hover:bg-primary/90 shadow-sm transition-colors duration-200"
        >
          + Novo Agendamento
        </button>
      </div>
      
      {/* Legenda de status */}
      <div className="status-legend mb-4">
        <div className="status-item">
          <div className="status-color scheduled"></div>
          <span>Agendado</span>
        </div>
        <div className="status-item">
          <div className="status-color confirmed"></div>
          <span>Confirmado</span>
        </div>
        <div className="status-item"><div className="status-color arrived"></div><span>Chegou</span></div>
        <div className="status-item"><div className="status-color in-progress"></div><span>Em atendimento</span></div>
        <div className="status-item"><div className="status-color ready"></div><span>Pet pronto</span></div>
        <div className="status-item">
          <div className="status-color completed"></div>
          <span>Finalizado</span>
        </div>
        <div className="status-item">
          <div className="status-color cancelled"></div>
          <span>Cancelado</span>
        </div>
      </div>

      <div style={{ height: '75vh' }}>
        <FullCalendar
          plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
          initialView="timeGridWeek"
          headerToolbar={{
            left: 'prev,next today',
            center: 'title',
            right: 'dayGridMonth,timeGridWeek,timeGridDay'
          }}
          events={calendarEvents}
          editable={true}
          selectable={true}
          dateClick={handleDateClick}
          eventClick={handleEventClick}
          locale={ptBrLocale}
          buttonText={{
            today: 'Hoje',
            month: 'Mês',
            week: 'Semana',
            day: 'Dia',
          }}
          height="100%"
          slotMinTime="07:00:00"
          slotMaxTime="19:00:00"
          allDaySlot={false}
          businessHours={{
            daysOfWeek: [1, 2, 3, 4, 5, 6], // Segunda a sábado
            startTime: '08:00',
            endTime: '18:00'
          }}
          eventDidMount={(info) => {
            // Evento montado no calendário
          }}
          eventsSet={(events) => {
            // Eventos definidos no calendário
          }}
        />
      </div>
      
      {/* Modal de formulário de agendamento */}
      <AppointmentFormModal
        isOpen={isModalOpen}
        onClose={handleCloseModal}
        appointment={selectedEvent}
        onSuccess={handleSuccess}
      />
      
      {/* Modal de ações do agendamento */}
      <Dialog open={isStatusModalOpen} onOpenChange={setIsStatusModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Ações do Agendamento</DialogTitle>
            <DialogDescription>
              Escolha uma ação para este agendamento. Você pode confirmar, finalizar, cancelar, criar prontuário ou editar os detalhes.
            </DialogDescription>
          </DialogHeader>
          {selectedAppointment && (
            <div className="space-y-4">
              <div className="text-sm text-gray-600">
                <p><strong>Serviço:</strong> {selectedAppointment.serviceType}</p>
                {selectedAppointment.servicePrice != null && (
                  <p><strong>Valor:</strong> {formatBRL(selectedAppointment.servicePrice)}{selectedAppointment.servicePriceVariable && selectedAppointment.serviceBasePrice != null ? ` (mínimo ${formatBRL(selectedAppointment.serviceBasePrice)}${selectedAppointment.hasInvoice || selectedAppointment.serviceCharged ? ' · já cobrado' : ' · ajuste em Editar'})` : ''}</p>
                )}
                <p><strong>Data:</strong> {selectedAppointment.date}</p>
                <p><strong>Horário:</strong> {selectedAppointment.time}</p>
                <p><strong>Status atual:</strong> {selectedAppointment.status || 'SCHEDULED'}</p>
              </div>
              
              <div className="flex flex-col gap-2">
                <div className="rounded border p-3 space-y-2">
                  <p className="text-sm font-medium">Especialista responsável</p>
                  <select aria-label="Especialista do agendamento" className="w-full rounded border px-3 py-2" value={selectedSpecialistId} onChange={event => setSelectedSpecialistId(event.target.value)}>
                    <option value="">Selecione um especialista</option>
                    {specialists.filter(specialist => specialist.active).map(specialist => <option key={specialist.id} value={specialist.id}>{specialist.user?.name || `Usuário #${specialist.userId}`} — {specialist.specialty}</option>)}
                  </select>
                  <div className="flex gap-2">
                    <Button type="button" size="sm" disabled={!selectedSpecialistId || assignSpecialist.isPending} onClick={() => assignSpecialist.mutate({ appointmentId: selectedAppointment.id, specialistId: Number(selectedSpecialistId) }, { onSuccess: assignment => setAssignmentId(assignment.id) })}>Associar</Button>
                    <Button type="button" size="sm" variant="outline" disabled={!assignmentId || confirmSpecialist.isPending} onClick={() => assignmentId && confirmSpecialist.mutate(assignmentId)}>Confirmar associação</Button>
                  </div>
                  {(assignSpecialist.isError || confirmSpecialist.isError) && <p className="text-xs text-red-600">{((assignSpecialist.error || confirmSpecialist.error) as Error).message}</p>}
                </div>
                {[
                  ['CONFIRMED', 'Confirmar agendamento', 'bg-blue-500 hover:bg-blue-600'],
                  ['ARRIVED', 'Registrar chegada', 'bg-sky-600 hover:bg-sky-700'],
                  ['IN_PROGRESS', 'Iniciar atendimento', 'bg-indigo-600 hover:bg-indigo-700'],
                  ['READY', 'Marcar pet pronto', 'bg-amber-600 hover:bg-amber-700'],
                  ['COMPLETED', 'Registrar entrega/finalização', 'bg-green-500 hover:bg-green-600'],
                ].map(([status, label, className]) => (
                  <Button key={status} onClick={() => handleStatusUpdate(status as any)} className={className} disabled={updateStatus.isPending}>
                    {label}
                  </Button>
                ))}
                
                <Button 
                  onClick={() => handleStatusUpdate('CANCELLED')}
                  variant="destructive"
                  disabled={updateStatus.isPending}
                >
                  Cancelar Agendamento
                </Button>
                
                {clinicalWriter && (
                <Button 
                   onClick={handleCreateMedicalRecord}
                   className="bg-purple-500 hover:bg-purple-600"
                 >
                   Criar Prontuário
                 </Button>
                )}
                 
                 <Button 
                   onClick={handleEditAppointment}
                   variant="outline"
                 >
                   Editar Agendamento
                 </Button>
              </div>
            </div>
          )}
        </DialogContent>
       </Dialog>
       
       {/* Modal de formulário de prontuário médico */}
       {selectedAppointment && (
         <LegacyMedicalRecordForm
           isOpen={isMedicalRecordModalOpen}
           onClose={() => setIsMedicalRecordModalOpen(false)}
           appointmentId={selectedAppointment.id}
           onSuccess={handleMedicalRecordSuccess}
         />
       )}
     </div>
   );
 };
