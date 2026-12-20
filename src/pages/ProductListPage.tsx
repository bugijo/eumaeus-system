import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Search, Package, AlertTriangle, Calendar, Trash2, Edit, FileUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { useProducts, useDeleteProduct, useStockStats } from '@/api/productApi';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import { useToast } from '@/components/ui/use-toast';
import type { Product } from '@/api/productApi';
import apiClient from '@/api/apiClient';

const ProductListPage: React.FC = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [searchTerm, setSearchTerm] = useState('');
  const [productToDelete, setProductToDelete] = useState<Product | null>(null);
  const [movementProductId, setMovementProductId] = useState('');
  const [lotCode, setLotCode] = useState('');
  const [lotQuantity, setLotQuantity] = useState('');
  const [lotExpiry, setLotExpiry] = useState('');
  const [movementReason, setMovementReason] = useState('');
  const [movementMessage, setMovementMessage] = useState('');
  const [changeLotId, setChangeLotId] = useState('');
  const [changeQuantity, setChangeQuantity] = useState('');
  const [changeReason, setChangeReason] = useState('');
  const [movementHistory, setMovementHistory] = useState<any[]>([]);
  const [historyProductName, setHistoryProductName] = useState('');
  
  const { data: products = [], isLoading, error } = useProducts();
  const { data: stats } = useStockStats();
  const deleteMutation = useDeleteProduct();

  // Filtrar produtos baseado no termo de busca
  const filteredProducts = products.filter(product =>
    product.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    product.supplier.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (product.barcode || '').includes(searchTerm.trim())
  );

  // Função para verificar se o produto está com estoque baixo.
  // Brinquedos não têm estoque mínimo por item: são vendidos em conjunto, sem reposição por unidade.
  const isLowStock = (quantity: number, category?: string | null) =>
    category !== 'Brinquedo' && quantity <= 10;

  // Função para verificar se o produto está próximo do vencimento
  const isExpiringSoon = (expirationDate: string) => {
    if (!expirationDate) return false;
    const today = new Date();
    const expDate = new Date(expirationDate);
    const diffTime = expDate.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays <= 30 && diffDays >= 0;
  };

  // Função para formatar data
  const formatDate = (dateString: string) => {
    if (!dateString) return '—';
    return new Date(`${dateString.slice(0, 10)}T12:00:00`).toLocaleDateString('pt-BR');
  };

  // Função para formatar preço
  const formatPrice = (price: number) => {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL'
    }).format(price);
  };

  // Função para excluir produto
  const handleDeleteProduct = async () => {
    if (!productToDelete) return;

    try {
      await deleteMutation.mutateAsync(productToDelete.id);
      toast({
        title: 'Produto excluído',
        description: `${productToDelete.name} foi excluído com sucesso.`,
      });
      setProductToDelete(null);
    } catch (error) {
      toast({
        title: 'Erro ao excluir produto',
        description: 'Ocorreu um erro ao tentar excluir o produto. Tente novamente.',
        variant: 'destructive',
      });
    }
  };

  const registerReceipt = async () => {
    try {
      await apiClient.post('/inventory/receipts', { productId: Number(movementProductId), lotCode, quantity: Number(lotQuantity), expiresAt: lotExpiry || undefined, reason: movementReason, idempotencyKey: `ui-receipt-${movementProductId}-${lotCode}-${lotQuantity}-${lotExpiry}` });
      setMovementMessage('Entrada registrada com lote e chave idempotente.');
    } catch (error: any) { setMovementMessage(error.response?.data?.error ?? 'Entrada recusada.'); }
  };

  const loadMovementHistory = async (product: Product) => {
    try {
      const response = await apiClient.get(`/inventory/movements?productId=${product.id}`);
      setMovementHistory(response.data.data ?? []);
      setHistoryProductName(product.name);
    } catch (error: any) { setMovementMessage(error.response?.data?.error ?? 'Histórico indisponível.'); }
  };

  const registerChange = async (type: 'adjustments' | 'losses' | 'returns') => {
    try {
      await apiClient.post(`/inventory/${type}`, { productId: Number(movementProductId), lotId: Number(changeLotId), quantity: Number(changeQuantity), reason: changeReason, idempotencyKey: `ui-${type}-${movementProductId}-${changeLotId}-${changeQuantity}-${changeReason}` });
      setMovementMessage(`${type === 'adjustments' ? 'Ajuste' : type === 'losses' ? 'Perda' : 'Devolução'} registrada.`);
    } catch (error: any) { setMovementMessage(error.response?.data?.error ?? 'Movimento recusado.'); }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8 text-center">
        <h2 className="text-xl text-destructive mb-2">Erro ao carregar produtos</h2>
        <p className="text-muted-foreground">Ocorreu um erro ao buscar os produtos. Tente novamente.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-3xl font-bold tracking-tight">Gestão de Estoque</h1>
          <p className="text-muted-foreground">
            Gerencie produtos, controle estoque e monitore vencimentos
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => navigate('/estoque/importar-nfe')} className="flex items-center gap-2">
            <FileUp className="h-4 w-4" />
            Importar NF-e (XML)
          </Button>
          <Button onClick={() => navigate('/estoque/novo')} className="flex items-center gap-2">
            <Plus className="h-4 w-4" />
            Novo Produto
          </Button>
        </div>
      </div>

      {/* Cards de Estatísticas */}
      {stats && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total de Itens</CardTitle>
              <Package className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.totalItems}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Valor Total</CardTitle>
              <Package className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{formatPrice(stats.totalValue)}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Estoque Baixo</CardTitle>
              <AlertTriangle className="h-4 w-4 text-warning-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-warning-muted-foreground">{stats.lowStockItems}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Vencendo em 30 dias</CardTitle>
              <Calendar className="h-4 w-4 text-destructive" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-destructive">{stats.expiringSoon}</div>
            </CardContent>
          </Card>
        </div>
      )}

      <Card>
        <CardHeader><CardTitle className="text-base">Entrada por lote</CardTitle><CardDescription>Registre validade e motivo; a chave evita duplicação acidental.</CardDescription></CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-6">
          <select aria-label="Produto do lote" className="h-10 rounded-md border bg-background px-3" value={movementProductId} onChange={event => setMovementProductId(event.target.value)}><option value="">Produto</option>{products.map(product => <option key={product.id} value={product.id}>{product.name}</option>)}</select>
          <Input aria-label="Lote" placeholder="Lote" value={lotCode} onChange={event => setLotCode(event.target.value)} />
          <Input aria-label="Quantidade" type="number" min="1" placeholder="Quantidade" value={lotQuantity} onChange={event => setLotQuantity(event.target.value)} />
          <Input aria-label="Validade" type="text" inputMode="numeric" placeholder="YYYY-MM-DD" pattern="\\d{4}-\\d{2}-\\d{2}" value={lotExpiry} onChange={event => setLotExpiry(event.target.value)} />
          <Input aria-label="Motivo" placeholder="Motivo" value={movementReason} onChange={event => setMovementReason(event.target.value)} />
          <Button onClick={registerReceipt}>Registrar entrada</Button>
          {movementMessage && <p role="status" className="text-sm md:col-span-6">{movementMessage}</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Ajuste, perda ou devolução</CardTitle><CardDescription>Ajustes exigem permissão de DONO; todos exigem justificativa e lote.</CardDescription></CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-5"><Input aria-label="ID do lote" placeholder="ID do lote" value={changeLotId} onChange={event => setChangeLotId(event.target.value)} /><Input aria-label="Quantidade do movimento" type="number" min="1" placeholder="Quantidade" value={changeQuantity} onChange={event => setChangeQuantity(event.target.value)} /><Input aria-label="Justificativa do movimento" placeholder="Justificativa" value={changeReason} onChange={event => setChangeReason(event.target.value)} /><Button variant="outline" onClick={() => registerChange('adjustments')}>Ajuste</Button><div className="flex gap-2"><Button variant="outline" onClick={() => registerChange('losses')}>Perda</Button><Button variant="outline" onClick={() => registerChange('returns')}>Devolução</Button></div></CardContent>
      </Card>

      {/* Filtros e Busca */}
      <Card>
        <CardHeader>
          <CardTitle>Produtos</CardTitle>
          <CardDescription>
            Lista de todos os produtos cadastrados no sistema
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center space-x-2 mb-4">
            <div className="relative flex-1">
              <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar por nome ou fornecedor..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-8"
              />
            </div>
          </div>

          {/* Tabela de Produtos */}
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Produto</TableHead>
                  <TableHead>Fornecedor</TableHead>
                  <TableHead>Quantidade</TableHead>
                  <TableHead>Preço</TableHead>
                  <TableHead>Validade</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredProducts.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-8">
                      <div className="flex flex-col items-center gap-2">
                        <Package className="h-8 w-8 text-muted-foreground" />
                        <p className="text-muted-foreground">
                          {searchTerm ? 'Nenhum produto encontrado' : 'Nenhum produto cadastrado'}
                        </p>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredProducts.map((product) => (
                    <TableRow key={product.id}>
                      <TableCell className="font-medium">{product.name}{product.barcode && <span className="block font-mono text-xs text-muted-foreground">{product.barcode}</span>}</TableCell>
                      <TableCell>{product.supplier}</TableCell>
                      <TableCell>
                        <span className={isLowStock(product.quantity, product.category) ? 'text-warning-muted-foreground font-semibold' : ''}>
                          {product.quantity}
                        </span>
                      </TableCell>
                      <TableCell>{formatPrice(product.salePrice ?? product.costPrice)}{product.salePrice != null && <span className="block text-xs text-muted-foreground">custo {formatPrice(product.costPrice)}</span>}</TableCell>
                      <TableCell>
                        <span className={isExpiringSoon(product.expirationDate) ? 'text-destructive font-semibold' : ''}>
                          {formatDate(product.expirationDate)}
                        </span>
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-1">
                          {isLowStock(product.quantity, product.category) && (
                            <Badge variant="outline" className="text-warning-muted-foreground border-warning-muted-foreground">
                              Estoque Baixo
                            </Badge>
                          )}
                          {isExpiringSoon(product.expirationDate) && (
                            <Badge variant="outline" className="text-destructive border-destructive">
                              Vencendo
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => loadMovementHistory(product)}
                          >Histórico</Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => navigate(`/estoque/editar/${product.id}`)}
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setProductToDelete(product)}
                            className="text-destructive hover:text-destructive/90"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {historyProductName && <Card><CardHeader><CardTitle className="text-base">Histórico de movimentações — {historyProductName}</CardTitle></CardHeader><CardContent><div className="space-y-2 text-sm">{movementHistory.map(item => <div key={item.id} className="flex justify-between border-b pb-2"><span>{item.type} · {item.reason}</span><span>{item.quantity} · lote {item.lot?.lotCode ?? item.lotId}</span></div>)}{!movementHistory.length && <p className="text-muted-foreground">Nenhuma movimentação registrada.</p>}</div></CardContent></Card>}

      {/* Dialog de Confirmação de Exclusão */}
      <AlertDialog open={!!productToDelete} onOpenChange={() => setProductToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar Exclusão</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja excluir o produto "{productToDelete?.name}"?
              Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteProduct}
              disabled={deleteMutation.isPending}
              className="bg-destructive hover:bg-destructive/90 text-destructive-foreground"
            >
              {deleteMutation.isPending ? 'Excluindo...' : 'Excluir'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default ProductListPage;
