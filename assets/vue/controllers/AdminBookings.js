import { defineComponent, ref, computed, onMounted, watch } from 'vue';

export default defineComponent({
    setup() {
        const bookings = ref([]);
        const isLoading = ref(true);

        // --- SYSTÈME DE NOTIFICATION (TOAST) ---
        const notification = ref({ show: false, message: '', type: 'success' });
        const showNotification = (message, type = 'success') => {
            notification.value = { show: true, message, type };
            setTimeout(() => { notification.value.show = false; }, 4000);
        };

        const searchQuery = ref('');
        const statusFilter = ref('');
        const timeFilter = ref('');
        const floorFilter = ref('');

        // --- NOUVEAU : Variables pour la pagination ---
        const currentPage = ref(1);
        const itemsPerPage = 10; // Nombre de réservations par page

        const cancelModal = ref({
            show: false,
            bookingId: null,
            status: null,
            reason: '',
            isLoading: false,
            error: ''
        });

        const refundModal = ref({
            show: false,
            booking: null,
            isLoading: false,
            error: ''
        });

        const fetchAllBookings = async () => {
            try {
                const response = await fetch('/api/admin/reservations');
                if (response.ok) {
                    bookings.value = await response.json();
                }
            } catch (error) {
                console.error("Erreur chargement admin :", error);
            } finally {
                isLoading.value = false;
            }
        };

        const openCancelModal = (booking) => {
            cancelModal.value = {
                show: true,
                bookingId: booking.id,
                status: booking.status,
                reason: '',
                isLoading: false,
                error: ''
            };
        };

        const closeCancelModal = () => {
            cancelModal.value.show = false;
        };

        const confirmCancellation = async (withRefund) => {
            if (cancelModal.value.reason.trim() === '') {
                cancelModal.value.error = "Le motif d'annulation est obligatoire.";
                return;
            }

            cancelModal.value.isLoading = true;
            cancelModal.value.error = '';

            try {
                const response = await fetch(`/api/admin/reservations/${cancelModal.value.bookingId}/status`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        status: 'ANNULEE',
                        reason: cancelModal.value.reason,
                        refund: withRefund
                    })
                });

                if (response.ok) {
                    const booking = bookings.value.find(b => b.id === cancelModal.value.bookingId);
                    if (booking) booking.status = 'ANNULEE';
                    showNotification("La réservation a été annulée avec succès.", "success");
                    closeCancelModal();
                } else {
                    const errorData = await response.json();
                    cancelModal.value.error = errorData.error || "Mise à jour impossible.";
                }
            } catch (error) {
                cancelModal.value.error = "Erreur de communication avec le serveur.";
            } finally {
                cancelModal.value.isLoading = false;
            }
        };

        const openRefundModal = (booking) => {
            refundModal.value = {
                show: true,
                booking: booking,
                isLoading: false,
                error: ''
            };
        };

        const closeRefundModal = () => {
            refundModal.value.show = false;
        };

        const confirmRefund = async () => {
            refundModal.value.isLoading = true;
            refundModal.value.error = '';

            try {
                const response = await fetch(`/api/admin/reservations/${refundModal.value.booking.id}/rembourser-caution`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' }
                });

                if (response.ok) {
                    refundModal.value.booking.isCautionRefunded = true;
                    showNotification("La caution a bien été recréditée sur le compte du client.", "success");
                    closeRefundModal();
                } else {
                    const errorData = await response.json();
                    refundModal.value.error = errorData.error || "Une erreur est survenue lors du remboursement.";
                    refundModal.value.isLoading = false;
                }
            } catch (error) {
                refundModal.value.error = "Erreur réseau lors de la communication avec le serveur.";
                refundModal.value.isLoading = false;
            }
        };

        const isPast = (dateStr) => {
            const [day, month, year] = dateStr.split('/');
            const endDate = new Date(year, month - 1, day);
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            return endDate < today;
        };

        const getStatusDisplay = (booking) => {
            if (booking.status !== 'ANNULEE' && isPast(booking.endDate)) {
                return { label: 'Terminée', badge: 'bg-info text-dark' };
            }

            switch (booking.status) {
                case 'ACOMPTE_PAYE': return { label: 'Acompte payé', badge: 'bg-warning text-dark' };
                case 'SOLDE_PAYE': return { label: 'Totalement payée', badge: 'bg-success' };
                case 'CONFIRMEE': return { label: 'Totalement payée', badge: 'bg-success' };
                case 'ANNULEE': return { label: 'Annulée', badge: 'bg-danger' };
                default: return { label: booking.status, badge: 'bg-secondary' };
            }
        };

        const availableFloors = computed(() => {
            const floors = new Set();
            bookings.value.forEach(booking => {
                booking.floors.forEach(floor => floors.add(floor));
            });
            return Array.from(floors);
        });

        const filteredBookings = computed(() => {
            return bookings.value.filter(booking => {
                const searchLower = searchQuery.value.toLowerCase();
                const matchesSearch = searchLower === '' ||
                    booking.clientName.toLowerCase().includes(searchLower) ||
                    booking.clientEmail.toLowerCase().includes(searchLower);

                const matchesStatus = statusFilter.value === '' || booking.status === statusFilter.value;

                let matchesTime = true;
                if (timeFilter.value === 'past') matchesTime = isPast(booking.endDate);
                else if (timeFilter.value === 'future') matchesTime = !isPast(booking.endDate);

                const matchesFloor = floorFilter.value === '' || booking.floors.includes(floorFilter.value);

                return matchesSearch && matchesStatus && matchesTime && matchesFloor;
            });
        });

        // --- NOUVEAU : Remise à 1 de la page si les filtres changent ---
        watch([searchQuery, statusFilter, timeFilter, floorFilter], () => {
            currentPage.value = 1;
        });

        // --- NOUVEAU : Logique de pagination ---
        const totalPages = computed(() => {
            return Math.ceil(filteredBookings.value.length / itemsPerPage) || 1;
        });

        const paginatedBookings = computed(() => {
            const start = (currentPage.value - 1) * itemsPerPage;
            const end = start + itemsPerPage;
            return filteredBookings.value.slice(start, end);
        });

        const nextPage = () => {
            if (currentPage.value < totalPages.value) currentPage.value++;
        };

        const prevPage = () => {
            if (currentPage.value > 1) currentPage.value--;
        };

        onMounted(fetchAllBookings);

        return {
            bookings, isLoading, getStatusDisplay,
            searchQuery, statusFilter, timeFilter, floorFilter, filteredBookings, availableFloors,
            cancelModal, openCancelModal, closeCancelModal, confirmCancellation,
            refundModal, openRefundModal, closeRefundModal, confirmRefund, notification,
            // Nouveaux retours pour la pagination
            currentPage, totalPages, paginatedBookings, nextPage, prevPage
        };
    },

    template: `
        <div class="container-fluid py-5 position-relative">
            <h2 class="mb-4 d-flex align-items-center" style="color: var(--vosges-sapin);">
                 Gestion des Réservations
            </h2>

            <div class="bg-light p-3 rounded border mb-4 shadow-sm">
                <div class="row g-3">
                    <div class="col-md-12">
                        <input type="text" class="form-control" v-model="searchQuery" placeholder="Rechercher un locataire par nom, prénom ou email...">
                    </div>
                    <div class="col-md-4">
                        <select class="form-select" v-model="timeFilter">
                            <option value="">Toutes les périodes</option>
                            <option value="future">Séjours à venir</option>
                            <option value="past">Séjours passés</option>
                        </select>
                    </div>
                    <div class="col-md-4">
                        <select class="form-select" v-model="floorFilter">
                            <option value="">Tous les étages</option>
                            <option v-for="floor in availableFloors" :key="floor" :value="floor">
                                {{ floor }}
                            </option>
                        </select>
                    </div>
                    <div class="col-md-4">
                        <select class="form-select" v-model="statusFilter">
                            <option value="">Tous les statuts</option>
                            <option value="ACOMPTE_PAYE">Acompte payé</option>
                            <option value="SOLDE_PAYE">Totalement payée</option>
                            <option value="ANNULEE">Annulée</option>
                        </select>
                    </div>
                </div>
            </div>

            <div class="d-flex justify-content-end mb-2 text-muted">
                <small class="fw-bold">{{ filteredBookings.length }} réservation(s) trouvée(s)</small>
            </div>

            <div v-if="isLoading" class="text-center py-5">
                <div class="spinner-border text-success" role="status"></div>
            </div>

            <div v-else-if="filteredBookings.length === 0" class="alert alert-info text-center">
                Aucune réservation ne correspond à vos filtres.
            </div>

            <div v-else>
                <div class="table-responsive shadow-sm rounded border bg-white mb-3">
                    <table class="table table-hover align-middle mb-0">
                        <thead class="table-light">
                            <tr>
                                <th>Client</th>
                                <th>Dates</th>
                                <th>Formule</th>
                                <th>Prix</th>
                                <th>Statut</th>
                                <th class="text-end">Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            <!-- NOUVEAU : Boucle sur paginatedBookings -->
                            <tr v-for="booking in paginatedBookings" :key="booking.id">
                                <td>
                                    <div class="fw-bold">{{ booking.clientName }}</div>
                                    <div class="text-muted small">{{ booking.clientEmail }}</div>
                                </td>
                                <td>
                                    <div>Du {{ booking.startDate }}</div>
                                    <div>Au {{ booking.endDate }}</div>
                                </td>
                                <td>
                                    <span v-for="floor in booking.floors" :key="floor" class="badge border text-dark fw-normal me-1">
                                        {{ floor }}
                                    </span>
                                </td>
                                <td class="fw-bold">{{ booking.totalPrice }}€</td>
                                <td>
                                    <span :class="'badge ' + getStatusDisplay(booking).badge">
                                        {{ getStatusDisplay(booking).label }}
                                    </span>
                                </td>
                                <td class="text-end">
                                    <button v-if="booking.status !== 'ANNULEE' && getStatusDisplay(booking).label !== 'Terminée'"
                                            @click="openCancelModal(booking)"
                                            class="btn btn-sm btn-outline-danger">
                                        Annuler
                                    </button>

                                    <div v-if="getStatusDisplay(booking).label === 'Terminée' && booking.cautionAmount > 0" class="d-inline-block">
                                        <button v-if="!booking.isCautionRefunded"
                                                @click="openRefundModal(booking)"
                                                class="btn btn-sm btn-outline-success ms-2">
                                            <i class="bi bi-shield-check"></i> Rendre la caution ({{ booking.cautionAmount }}€)
                                        </button>
                                        <span v-else class="badge bg-success-subtle text-success border border-success-decimal p-2 ms-2">
                                            <i class="bi bi-check-circle-fill"></i> Caution restituée
                                        </span>
                                    </div>
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>

                <!-- NOUVEAU : Contrôles de pagination -->
                <div v-if="totalPages > 1" class="d-flex justify-content-between align-items-center mt-3">
                    <span class="text-muted small">
                        Affichage page {{ currentPage }} sur {{ totalPages }}
                    </span>
                    <div class="btn-group">
                        <button @click="prevPage" :disabled="currentPage === 1" class="btn btn-sm btn-outline-secondary">
                            <i class="bi bi-chevron-left"></i> Précédent
                        </button>
                        <button @click="nextPage" :disabled="currentPage === totalPages" class="btn btn-sm btn-outline-secondary">
                            Suivant <i class="bi bi-chevron-right"></i>
                        </button>
                    </div>
                </div>
            </div>

            <!-- MODALES RESTENT IDENTIQUES -->
            <div v-if="refundModal.show" class="modal d-block" tabindex="-1" style="background-color: rgba(0,0,0,0.5); z-index: 1050;">
                <div class="modal-dialog modal-dialog-centered">
                    <div class="modal-content border-0 shadow-lg">
                        <div class="modal-header bg-success text-white border-0">
                            <h5 class="modal-title">
                                <i class="bi bi-shield-check me-2"></i> Restitution de la caution
                            </h5>
                        </div>
                        <div class="modal-body p-4 text-center">
                            <p class="mb-3 fs-5">
                                Voulez-vous vraiment rembourser la caution de <strong class="text-success">{{ refundModal.booking.cautionAmount }}€</strong> à <strong>{{ refundModal.booking.clientName }}</strong> ?
                            </p>
                            <p class="text-muted small">
                                Cette action va envoyer un ordre de remboursement à Stripe. Elle est irréversible.
                            </p>

                            <div v-if="refundModal.error" class="alert alert-danger py-2 small fw-bold mt-3 text-start">
                                {{ refundModal.error }}
                            </div>
                        </div>
                        <div class="modal-footer bg-light border-0 justify-content-center">
                            <button type="button" class="btn btn-secondary px-4" @click="closeRefundModal" :disabled="refundModal.isLoading">Retour</button>
                            <button type="button" class="btn btn-success px-4" @click="confirmRefund" :disabled="refundModal.isLoading">
                                <span v-if="refundModal.isLoading" class="spinner-border spinner-border-sm me-2"></span>
                                Oui, rembourser
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            <div v-if="cancelModal.show" class="modal d-block" tabindex="-1" style="background-color: rgba(0,0,0,0.5); z-index: 1050;">
                <div class="modal-dialog modal-dialog-centered">
                    <div class="modal-content border-0 shadow-lg">
                        <div class="modal-header bg-danger text-white border-0">
                            <h5 class="modal-title">
                                <i class="bi bi-exclamation-triangle-fill me-2"></i> Annuler la réservation
                            </h5>
                        </div>
                        <div class="modal-body p-4">
                            <p class="text-muted small mb-3">
                                L'annulation est irréversible. Un email contenant ce motif sera envoyé au client et le processus de remboursement sera initié.
                            </p>

                            <div v-if="cancelModal.error" class="alert alert-danger py-2 small fw-bold">
                                {{ cancelModal.error }}
                            </div>

                            <div class="mb-3">
                                <label class="form-label fw-bold" style="color: var(--vosges-roche);">Motif de l'annulation <span class="text-danger">*</span></label>
                                <textarea v-model="cancelModal.reason" class="form-control" rows="4" placeholder="Veuillez expliquer au client la raison de cette annulation..." required></textarea>
                            </div>
                        </div>
                        <div class="modal-footer bg-light border-0 justify-content-between">
                            <button type="button" class="btn btn-secondary" @click="closeCancelModal" :disabled="cancelModal.isLoading">Retour</button>

                            <div v-if="cancelModal.status === 'ACOMPTE_PAYE'">
                                <button type="button" class="btn btn-warning me-2" @click="confirmCancellation(false)" :disabled="cancelModal.isLoading">
                                    <span v-if="cancelModal.isLoading" class="spinner-border spinner-border-sm me-2"></span>
                                    Annuler (Garder l'acompte)
                                </button>
                                <button type="button" class="btn btn-danger" @click="confirmCancellation(true)" :disabled="cancelModal.isLoading">
                                    <span v-if="cancelModal.isLoading" class="spinner-border spinner-border-sm me-2"></span>
                                    Annuler & Rembourser l'acompte
                                </button>
                            </div>
                            <div v-else>
                                <button type="button" class="btn btn-warning me-2" @click="confirmCancellation(false)" :disabled="cancelModal.isLoading">
                                    <span v-if="cancelModal.isLoading" class="spinner-border spinner-border-sm me-2"></span>
                                    Annuler (Aucun remboursement)
                                </button>
                                <button type="button" class="btn btn-danger" @click="confirmCancellation(true)" :disabled="cancelModal.isLoading">
                                    <span v-if="cancelModal.isLoading" class="spinner-border spinner-border-sm me-2"></span>
                                    Annuler & Rembourser la totalité
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <div v-if="notification.show" class="toast-container position-fixed bottom-0 end-0 p-3" style="z-index: 1100;">
                <div class="toast show align-items-center text-white border-0 shadow" :class="notification.type === 'success' ? 'bg-success' : 'bg-danger'" role="alert">
                    <div class="d-flex">
                        <div class="toast-body fw-bold">
                            <i class="bi me-2" :class="notification.type === 'success' ? 'bi-check-circle-fill' : 'bi-exclamation-octagon-fill'"></i>
                            {{ notification.message }}
                        </div>
                        <button type="button" class="btn-close btn-close-white me-2 m-auto" @click="notification.show = false"></button>
                    </div>
                </div>
            </div>

        </div>
    `
});
