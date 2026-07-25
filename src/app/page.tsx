/**
 * Arquivo: src/app/page.tsx
 * Módulo: Painel Operacional da Cozinha (Kanban)
 * Desenvolvido por: Júlio Carnicelli
 */

'use client';

import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { useStore } from '@/context/StoreContext';
import { useRouter } from 'next/navigation';
import { MessageCircle, Clock, DollarSign, Store as StoreIcon, ChevronRight, ChevronLeft, Plus, X, LogOut } from 'lucide-react';

interface OrderItem {
  product_name: string;
  quantity: number;
  customization_details: string;
}

interface Order {
  id: string;
  store_id: string;
  display_code: number;
  status: string;
  delivery_type: string;
  delivery_date: string;
  delivery_time: string;
  total_amount: number;
  deposit_amount: number;
  balance_due: number;
  notes: string;
  customers: { name: string; phone: string };
  order_items: OrderItem[];
}

const STATUS_COLUMNS = [
  { id: 'PENDING_PAYMENT', title: 'Aguardando Sinal', color: 'border-amber-400 bg-amber-50/50' },
  { id: 'CONFIRMED', title: 'Sinal Confirmado', color: 'border-blue-400 bg-blue-50/50' },
  { id: 'IN_PRODUCTION', title: 'Em Produção', color: 'border-purple-400 bg-purple-50/50' },
  { id: 'READY', title: 'Pronto p/ Saída', color: 'border-emerald-400 bg-emerald-50/50' },
];

export default function KitchenPage() {
  const router = useRouter();
  const { store, loading: storeLoading } = useStore();
  
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Estados do Formulário de Pedido
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryType, setDeliveryType] = useState('DELIVERY');
  const [deliveryTime, setDeliveryTime] = useState('15:00');
  const [productName, setProductName] = useState('');
  const [productQuantity, setProductQuantity] = useState(1);
  const [customizationDetails, setCustomizationDetails] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [depositAmount, setDepositAmount] = useState('');

  // Título dinâmico da aba com autoria
  useEffect(() => {
    const storeTitle = store?.name ? `${store.name} — Painel da Cozinha` : 'Painel da Cozinha';
    document.title = `${storeTitle} | Desenvolvido por Júlio Carnicelli`;
  }, [store?.name]);

  // Validação de Sessão
  useEffect(() => {
    async function checkUserSession() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        router.push('/login');
      }
    }
    checkUserSession();
  }, [router]);

  const fetchOrders = useCallback(async () => {
    if (!store?.id) return;
    setLoading(true);

    const { data, error } = await supabase
      .from('orders')
      .select(`
        *,
        customers (name, phone),
        order_items (product_name, quantity, customization_details)
      `)
      .eq('store_id', store.id)
      .order('display_code', { ascending: true });

    if (error) {
      console.error('Erro ao buscar pedidos:', error);
    } else {
      setOrders((data as Order[]) || []);
    }
    setLoading(false);
  }, [store?.id]);

  useEffect(() => {
    if (!store?.id) return;
    
    fetchOrders();

    const channel = supabase
      .channel(`kitchen-store-${store.id}-realtime`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'orders',
          filter: `store_id=eq.${store.id}`,
        },
        () => {
          fetchOrders();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [store?.id, fetchOrders]);

  async function updateOrderStatus(orderId: string, currentStatus: string, direction: 'next' | 'prev') {
    const currentIndex = STATUS_COLUMNS.findIndex((col) => col.id === currentStatus);
    const nextIndex = direction === 'next' ? currentIndex + 1 : currentIndex - 1;

    if (nextIndex < 0 || nextIndex >= STATUS_COLUMNS.length) return;

    const newStatus = STATUS_COLUMNS[nextIndex].id;
    setUpdatingId(orderId);

    setOrders((prev) =>
      prev.map((ord) => (ord.id === orderId ? { ...ord, status: newStatus } : ord))
    );

    const { error } = await supabase
      .from('orders')
      .update({ status: newStatus })
      .eq('id', orderId);

    if (error) {
      console.error('Erro ao atualizar status:', error);
      fetchOrders();
    }

    setUpdatingId(null);
  }

  async function handleCreateOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!store?.id) return;
    setSubmitting(true);

    try {
      const total = parseFloat(totalAmount) || 0;
      const deposit = parseFloat(depositAmount) || 0;
      const today = new Date().toISOString().split('T')[0];

      const { error } = await supabase.rpc('create_full_order', {
        p_customer_name: customerName,
        p_customer_phone: customerPhone,
        p_delivery_type: deliveryType,
        p_delivery_date: today,
        p_delivery_time: deliveryTime,
        p_total_amount: total,
        p_deposit_amount: deposit,
        p_product_name: productName,
        p_quantity: productQuantity,
        p_customization_details: customizationDetails,
      });

      if (error) throw error;

      setIsModalOpen(false);
      resetForm();
      fetchOrders();
    } catch (err: any) {
      console.error('Erro ao cadastrar pedido:', err);
      alert(`Erro ao cadastrar pedido: ${err.message || 'Verifique os dados'}`);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push('/login');
  }

  function resetForm() {
    setCustomerName('');
    setCustomerPhone('');
    setDeliveryType('DELIVERY');
    setDeliveryTime('15:00');
    setProductName('');
    setProductQuantity(1);
    setCustomizationDetails('');
    setTotalAmount('');
    setDepositAmount('');
  }

  function getWhatsAppLink(phone: string, customerName: string, code: number, status: string, balance: number) {
    const cleanPhone = phone?.replace(/\D/g, '') || '';
    let msg = `Olá *${customerName}*! Sobre o seu pedido *#${code}*: `;

    if (status === 'PENDING_PAYMENT') msg += 'Aguardamos a confirmação do sinal para iniciar a produção! 🎂';
    if (status === 'CONFIRMED') msg += 'Seu sinal foi recebido e seu pedido já está confirmado!';
    if (status === 'IN_PRODUCTION') msg += 'Seu pedido já entrou em produção na nossa cozinha!';
    if (status === 'READY') msg += `Seu pedido está pronto! ${balance > 0 ? `Lembrando que o saldo restante é R$ ${balance.toFixed(2)}.` : ''}`;

    return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`;
  }

  if (storeLoading) {
    return <div className="min-h-screen bg-slate-100 flex items-center justify-center text-slate-500 font-medium">Carregando painel da cozinha...</div>;
  }

  return (
    <div className="min-h-screen bg-slate-100 p-6 flex flex-col justify-between">
      <div>
        {/* Header Operacional */}
        <header className="mb-6 flex items-center justify-between bg-white p-4 rounded-xl shadow-xs border border-slate-200">
          <div className="flex items-center gap-3">
            {store?.logo_url ? (
              <img 
                src={store.logo_url} 
                alt={store.name} 
                className="w-12 h-12 rounded-lg object-cover border border-pink-200 shadow-xs" 
              />
            ) : (
              <div className="bg-pink-100 p-2.5 rounded-lg text-pink-600">
                <StoreIcon className="w-6 h-6" />
              </div>
            )}
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-slate-800">{store?.name || "Painel da Cozinha"}</h1>
                {store?.unit_type && (
                  <span className="text-[10px] bg-pink-50 text-pink-700 font-semibold px-2 py-0.5 rounded-full border border-pink-200">
                    {store.unit_type}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">{store?.phone ? `Contato: ${store.phone}` : "Gestão de Pedidos"}</p>
            </div>
          </div>

          <div className="flex gap-2 items-center">
            <button
              onClick={() => setIsModalOpen(true)}
              className="text-xs bg-pink-600 hover:bg-pink-700 text-white font-medium px-3 py-2 rounded-lg transition flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Novo Pedido
            </button>
            <button 
              onClick={fetchOrders} 
              className="text-xs bg-slate-800 text-white px-3 py-2 rounded-lg hover:bg-slate-700 transition cursor-pointer"
            >
              Atualizar Dados
            </button>
            <button
              onClick={handleLogout}
              title="Sair do Sistema"
              className="text-xs bg-red-50 hover:bg-red-100 text-red-600 p-2 rounded-lg transition border border-red-200 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Grid do Kanban */}
        {loading ? (
          <div className="text-center py-12 text-slate-500 font-medium">Carregando pedidos...</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {STATUS_COLUMNS.map((col, colIndex) => {
              const colOrders = orders.filter((o) => o.status === col.id);
              return (
                <div key={col.id} className={`rounded-xl border-t-4 ${col.color} p-4 bg-slate-50/80 shadow-xs border border-slate-200`}>
                  <div className="flex justify-between items-center mb-3">
                    <h2 className="font-semibold text-slate-700 text-sm">{col.title}</h2>
                    <span className="bg-slate-200 text-slate-700 text-xs px-2 py-0.5 rounded-full font-bold">
                      {colOrders.length}
                    </span>
                  </div>

                  <div className="space-y-3">
                    {colOrders.map((order) => (
                      <div 
                        key={order.id} 
                        className={`bg-white p-4 rounded-lg border border-slate-200 shadow-xs space-y-2 transition-all ${
                          updatingId === order.id ? 'opacity-50 pointer-events-none' : ''
                        }`}
                      >
                        <div className="flex justify-between items-start">
                          <span className="font-bold text-pink-600 text-sm">#{order.display_code}</span>
                          <span className="text-xs bg-slate-100 px-2 py-0.5 rounded text-slate-600 font-medium">
                            {order.delivery_type === 'DELIVERY' ? '🛵 Entrega' : '🏪 Retirada'}
                          </span>
                        </div>

                        <h3 className="font-semibold text-slate-800 text-sm">{order.customers?.name}</h3>

                        <div className="bg-slate-50 p-2 rounded text-xs text-slate-600 space-y-1 border border-slate-100">
                          {order.order_items?.map((item, idx) => (
                            <div key={idx}>
                              <p className="font-medium text-slate-700">{item.quantity}x {item.product_name}</p>
                              {item.customization_details && (
                                <p className="text-[10px] text-slate-500 italic">{item.customization_details}</p>
                              )}
                            </div>
                          ))}
                        </div>

                        <div className="flex items-center justify-between text-xs text-slate-600 pt-1 border-t border-slate-100">
                          <div className="flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-slate-400" />
                            <span>{order.delivery_time?.substring(0, 5)}</span>
                          </div>
                          <div className="flex items-center gap-1 font-semibold text-slate-700">
                            <DollarSign className="w-3.5 h-3.5 text-emerald-600" />
                            <span>R$ {order.balance_due?.toFixed(2)} pendente</span>
                          </div>
                        </div>

                        <a
                          href={getWhatsAppLink(
                            order.customers?.phone,
                            order.customers?.name,
                            order.display_code,
                            order.status,
                            order.balance_due
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full mt-2 flex items-center justify-center gap-1.5 bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-medium py-1.5 rounded-md transition"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          Avisar no WhatsApp
                        </a>

                        <div className="flex gap-2 pt-2 border-t border-slate-100">
                          {colIndex > 0 && (
                            <button
                              onClick={() => updateOrderStatus(order.id, order.status, 'prev')}
                              className="flex-1 flex items-center justify-center gap-1 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs py-1.5 px-2 rounded-md transition font-medium cursor-pointer"
                            >
                              <ChevronLeft className="w-3.5 h-3.5" /> Voltar
                            </button>
                          )}
                          {colIndex < STATUS_COLUMNS.length - 1 && (
                            <button
                              onClick={() => updateOrderStatus(order.id, order.status, 'next')}
                              className="flex-1 flex items-center justify-center gap-1 bg-slate-800 hover:bg-slate-900 text-white text-xs py-1.5 px-2 rounded-md transition font-medium cursor-pointer"
                            >
                              Avançar <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* RODAPÉ COM ASSINATURA */}
      <footer className="mt-12 py-4 border-t border-slate-200 text-center text-xs text-slate-400 flex flex-col sm:flex-row items-center justify-between gap-2">
        <span>© {new Date().getFullYear()} SaaS Confeitarias — Todos os direitos reservados.</span>
        <span className="font-medium text-slate-600">Desenvolvido por Júlio Carnicelli</span>
      </footer>

      {/* MODAL DE NOVO PEDIDO */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg overflow-hidden border border-slate-200">
            <div className="flex justify-between items-center p-4 border-b border-slate-100">
              <h2 className="font-bold text-slate-800 text-base">Cadastrar Novo Pedido</h2>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateOrder} className="p-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Nome do Cliente</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Maria Souza"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="w-full text-xs p-2 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-pink-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">WhatsApp</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: 48999998888"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    className="w-full text-xs p-2 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-pink-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Tipo de Entrega</label>
                  <select
                    value={deliveryType}
                    onChange={(e) => setDeliveryType(e.target.value)}
                    className="w-full text-xs p-2 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-pink-500 bg-white"
                  >
                    <option value="DELIVERY">🛵 Entrega</option>
                    <option value="PICKUP">🏪 Retirada</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Horário Prometido</label>
                  <input
                    type="time"
                    required
                    value={deliveryTime}
                    onChange={(e) => setDeliveryTime(e.target.value)}
                    className="w-full text-xs p-2 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-pink-500"
                  />
                </div>
              </div>

              <div className="border-t border-slate-100 pt-2 space-y-2">
                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">Produto</label>
                    <input
                      type="text"
                      required
                      placeholder="Ex: Bolo de Ninho com Morango"
                      value={productName}
                      onChange={(e) => setProductName(e.target.value)}
                      className="w-full text-xs p-2 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-pink-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Qtd</label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={productQuantity}
                      onChange={(e) => setProductQuantity(parseInt(e.target.value) || 1)}
                      className="w-full text-xs p-2 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-pink-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Detalhes / Observações</label>
                  <input
                    type="text"
                    placeholder="Ex: Recheio de ninho, topo escrito Parabéns"
                    value={customizationDetails}
                    onChange={(e) => setCustomizationDetails(e.target.value)}
                    className="w-full text-xs p-2 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-pink-500"
                  />
                </div>
              </div>

              <div className="border-t border-slate-100 pt-2 grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Valor Total (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    placeholder="150.00"
                    value={totalAmount}
                    onChange={(e) => setTotalAmount(e.target.value)}
                    className="w-full text-xs p-2 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-pink-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Sinal Pago (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="50.00"
                    value={depositAmount}
                    onChange={(e) => setDepositAmount(e.target.value)}
                    className="w-full text-xs p-2 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-pink-500"
                  />
                </div>
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="text-xs px-3 py-2 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="text-xs px-4 py-2 rounded bg-pink-600 hover:bg-pink-700 text-white font-medium transition disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Salvando...' : 'Salvar Pedido'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}