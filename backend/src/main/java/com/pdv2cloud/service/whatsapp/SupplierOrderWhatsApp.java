package com.pdv2cloud.service.whatsapp;

import com.pdv2cloud.model.dto.SupplierOrderDTO;
import com.pdv2cloud.model.dto.SupplierOrderItemDTO;
import com.pdv2cloud.model.entity.Supplier;
import com.pdv2cloud.model.entity.SupplierOrder;
import com.pdv2cloud.repository.SupplierOrderRepository;
import com.pdv2cloud.repository.SupplierRepository;
import com.pdv2cloud.service.SupplierOrderService;
import java.math.BigDecimal;
import java.text.Collator;
import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.time.format.DateTimeFormatter;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Manda o pedido ao fornecedor pelo WhatsApp da loja, depois do sim do comprador. */
@Service
public class SupplierOrderWhatsApp {

    public static final String KIND = "PEDIDO";
    private static final Locale BR = Locale.forLanguageTag("pt-BR");
    private static final Map<String, String> UNIT = Map.of("UN", "un.", "CX", "cx", "KG", "kg", "DZ", "dz", "FD", "fardo", "PC", "pct");

    private final SupplierOrderRepository orders;
    private final SupplierRepository suppliers;
    private final SupplierOrderService orderService;
    private final StoreWhatsAppService store;
    private final WhatsAppOutbox outbox;

    public SupplierOrderWhatsApp(SupplierOrderRepository orders, SupplierRepository suppliers, SupplierOrderService orderService,
                                 StoreWhatsAppService store, WhatsAppOutbox outbox) {
        this.orders = orders;
        this.suppliers = suppliers;
        this.orderService = orderService;
        this.store = store;
        this.outbox = outbox;
    }

    public record Sent(SupplierOrderDTO order, WhatsAppOutbox.Delivery delivery) {}

    /**
     * Rascunho: marca como ENVIADO e coloca na fila, na mesma transação.
     * Pedido já enviado: manda de novo.
     *
     * @param phone número digitado na tela; vira o telefone do fornecedor
     */
    @Transactional
    public Sent send(UUID marketId, UUID orderId, String phone, String actor) {
        SupplierOrder order = orders.findByIdWithItems(orderId, marketId)
            .orElseThrow(() -> new NoSuchElementException("Pedido não encontrado"));
        Supplier supplier = order.getSupplier();
        if (supplier == null) {
            throw new IllegalStateException("Escolha o fornecedor antes de enviar o pedido");
        }
        if (!store.connected(marketId)) {
            throw new IllegalStateException("O WhatsApp da loja não está conectado.");
        }
        boolean typed = phone != null && !phone.isBlank();
        String to = Phones.brazilian(typed ? phone : supplier.getTelefone());
        if (to == null) {
            throw new IllegalArgumentException(typed ? "Número de WhatsApp inválido: use DDD + número."
                : "Este fornecedor está sem WhatsApp no cadastro. Informe o número com DDD.");
        }
        if (typed && !to.equals(Phones.brazilian(supplier.getTelefone()))) {
            supplier.setTelefone(phone.trim().length() > 20 ? to : phone.trim());
            suppliers.save(supplier);
        }
        if (!order.canSend() && order.getStatus() != SupplierOrder.Status.ENVIADO) {
            throw new IllegalStateException("Pedido não pode ser enviado no status " + order.getStatus());
        }
        SupplierOrderDTO dto = order.canSend() ? orderService.sendOrder(marketId, orderId) : SupplierOrderDTO.from(order, true);
        String name = displayName(dto);
        return new Sent(dto, outbox.enqueue(marketId, KIND, orderId, to, name, text(dto, order.getMarket().getName()), actor));
    }

    static String displayName(SupplierOrderDTO o) {
        return o.supplierFantasia() != null && !o.supplierFantasia().isBlank() ? o.supplierFantasia().trim() : o.supplierName();
    }

    /**
     * Mesmo texto de orderMessage.ts, com o nome da loja. Sem preços: o custo
     * registrado é estimativa da loja e não vai ao fornecedor.
     */
    static String text(SupplierOrderDTO o, String storeName) {
        StringBuilder sb = new StringBuilder("*Pedido ").append(o.orderNumber()).append("*\n");
        if (storeName != null && !storeName.isBlank()) {
            sb.append("Loja: ").append(storeName.trim()).append('\n');
        }
        sb.append("Fornecedor: ").append(displayName(o)).append('\n');
        if (o.orderDate() != null) {
            sb.append("Data: ").append(o.orderDate().format(DateTimeFormatter.ofPattern("dd/MM/yyyy"))).append('\n');
        }
        List<SupplierOrderItemDTO> items = o.items().stream()
            .sorted(Comparator.comparing(SupplierOrderItemDTO::productName, Collator.getInstance(BR))).toList();
        items.forEach(i -> sb.append("\n• ").append(line(i)));
        sb.append("\n\n").append(items.size()).append(items.size() == 1 ? " item" : " itens");
        if (o.notes() != null && !o.notes().isBlank()) {
            sb.append("\nObs.: ").append(o.notes().trim());
        }
        return sb.toString();
    }

    private static String line(SupplierOrderItemDTO i) {
        String unit = i.unitType() == null ? "UN" : i.unitType();
        String pack = i.unitsPerPack() != null && i.unitsPerPack().signum() > 0 && !"UN".equals(unit) && !"KG".equals(unit)
            ? " (" + qty(i.unitsPerPack()) + " un.)" : "";
        return qty(i.quantityRequested()) + " " + UNIT.getOrDefault(unit, unit.toLowerCase(BR)) + pack + " — " + i.productName();
    }

    private static String qty(BigDecimal v) {
        return new DecimalFormat("#,##0.###", DecimalFormatSymbols.getInstance(BR)).format(v == null ? BigDecimal.ZERO : v);
    }
}
