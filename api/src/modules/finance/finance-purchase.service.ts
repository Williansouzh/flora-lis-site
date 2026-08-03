import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Product, ProductDocument } from '../products/schemas/product.schema';
import { StockService } from '../stock/stock.service';
import { CreatePurchaseDto, ReceivePurchaseDto } from './dto/finance.dto';
import {
  FinancialCategory, FinancialCategoryDocument, FinancialEntry, FinancialEntryDocument,
  PurchaseOrder, PurchaseOrderDocument, Supplier, SupplierDocument,
} from './schemas/finance.schema';

@Injectable()
export class FinancePurchaseService {
  constructor(
    @InjectModel(Supplier.name) private readonly suppliers: Model<SupplierDocument>,
    @InjectModel(FinancialCategory.name) private readonly categories: Model<FinancialCategoryDocument>,
    @InjectModel(FinancialEntry.name) private readonly entries: Model<FinancialEntryDocument>,
    @InjectModel(PurchaseOrder.name) private readonly purchases: Model<PurchaseOrderDocument>,
    @InjectModel(Product.name) private readonly products: Model<ProductDocument>,
    private readonly stock: StockService,
  ) {}

  async create(dto: CreatePurchaseDto, by: string) {
    const supplier = await this.suppliers.findById(dto.supplierId).exec();
    if (!supplier?.active) throw new BadRequestException('Fornecedor inválido.');
    const products = await this.products.find({ _id: { $in: dto.items.map((item) => item.productId) } }).exec();
    const byId = new Map(products.map((product) => [product.id, product]));
    const items = dto.items.map((item) => {
      const product = byId.get(item.productId);
      if (!product) throw new BadRequestException(`Produto inválido: ${item.productId}`);
      return {
        productId: product._id, productName: product.name,
        orderedQuantity: item.quantity, receivedQuantity: 0, unitCost: item.unitCost,
        expiresAt: item.expiresAt ? new Date(item.expiresAt) : null,
      };
    });
    const subtotal = items.reduce((sum, item) => sum + item.orderedQuantity * item.unitCost, 0);
    const total = subtotal + (dto.freightAmount ?? 0) - (dto.discountAmount ?? 0);
    const installments = dto.paymentPlan.reduce((sum, part) => sum + part.amount, 0);
    if (total <= 0 || installments !== total) {
      throw new BadRequestException('As parcelas devem somar o total da compra.');
    }
    return this.purchases.create({
      number: `CP-${Date.now().toString(36).toUpperCase()}`,
      supplierId: supplier._id, supplierName: supplier.name, status: 'draft',
      expectedAt: dto.expectedAt ? new Date(dto.expectedAt) : null,
      items, freightAmount: dto.freightAmount ?? 0, discountAmount: dto.discountAmount ?? 0,
      total, paymentPlan: dto.paymentPlan.map((part, index) => ({
        installment: index + 1, dueDate: new Date(part.dueDate), amount: part.amount,
      })),
      notes: dto.notes ?? '', createdBy: by,
    });
  }

  async order(id: string) {
    const purchase = await this.purchases.findById(id).exec();
    if (!purchase || purchase.status !== 'draft') {
      throw new BadRequestException('Compra não está em rascunho.');
    }
    const category = await this.categories.findOne({ systemKey: 'purchases' }).exec();
    const entryIds: Types.ObjectId[] = [];
    for (const part of purchase.paymentPlan) {
      const sourceKey = `payable:purchase:${purchase.id}:installment:${part.installment}`;
      const entry = await this.entries.findOneAndUpdate(
        { 'origin.sourceKey': sourceKey },
        { $setOnInsert: {
          direction: 'payable', description: `${purchase.number} · Parcela ${part.installment}`,
          counterpartType: 'supplier', counterpartId: String(purchase.supplierId),
          counterpartName: purchase.supplierName, categoryId: category?._id ?? null,
          competenceDate: new Date(), issueDate: new Date(), dueDate: part.dueDate,
          originalAmount: part.amount, netAmount: part.amount, settledAmount: 0,
          openAmount: part.amount, status: 'scheduled',
          origin: { type: 'purchase', id: purchase.id, installment: part.installment, sourceKey },
          createdBy: 'sistema',
        } },
        { upsert: true, new: true },
      ).exec();
      entryIds.push(entry._id);
    }
    purchase.status = 'ordered';
    purchase.orderedAt = new Date();
    purchase.payableEntryIds = entryIds;
    return purchase.save();
  }

  async receive(id: string, dto: ReceivePurchaseDto, by: string) {
    const purchase = await this.purchases.findById(id).exec();
    if (!purchase || !['ordered', 'partially_received'].includes(purchase.status)) {
      throw new BadRequestException('Compra não pode ser recebida.');
    }
    for (const received of dto.items) {
      const item = purchase.items.find((candidate) => String(candidate.productId) === received.productId);
      if (!item || item.receivedQuantity + received.quantity > item.orderedQuantity) {
        throw new BadRequestException('Quantidade recebida excede a compra.');
      }
      await this.stock.restock(received.productId, received.quantity, `Recebimento ${purchase.number}`, by, {
        cost: item.unitCost,
        expiresAt: received.expiresAt ?? item.expiresAt?.toISOString(),
      });
      item.receivedQuantity += received.quantity;
    }
    purchase.status = purchase.items.every((item) => item.receivedQuantity === item.orderedQuantity)
      ? 'received'
      : 'partially_received';
    return purchase.save();
  }
}
