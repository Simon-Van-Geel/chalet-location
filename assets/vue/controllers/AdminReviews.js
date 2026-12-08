import { defineComponent, ref, computed, onMounted } from 'vue';

export default defineComponent({
    setup() {
        const reviews = ref([]);
        const isLoading = ref(true);

        // --- NOUVEAU : Système de Notification (Toast) ---
        const notification = ref({ show: false, message: '', type: 'success' });
        const showNotification = (message, type = 'success') => {
            notification.value = { show: true, message, type };
            setTimeout(() => { notification.value.show = false; }, 4000);
        };

        // --- NOUVEAU : Système de Modale pour la suppression ---
        const deleteModal = ref({ show: false, reviewId: null, isLoading: false });

        const openDeleteModal = (id) => {
            deleteModal.value = { show: true, reviewId: id, isLoading: false };
        };

        const closeDeleteModal = () => {
            deleteModal.value.show = false;
        };

        const currentPage = ref(1);
        const itemsPerPage = 10;

        const fetchReviews = async () => {
            try {
                const response = await fetch('/api/admin/reviews');
                if (response.ok) {
                    reviews.value = await response.json();
                }
            } catch (error) {
                console.error("Erreur lors du chargement des avis :", error);
            } finally {
                isLoading.value = false;
            }
        };

        const totalPages = computed(() => {
            return Math.ceil(reviews.value.length / itemsPerPage) || 1;
        });

        const paginatedReviews = computed(() => {
            const start = (currentPage.value - 1) * itemsPerPage;
            const end = start + itemsPerPage;
            return reviews.value.slice(start, end);
        });

        const nextPage = () => {
            if (currentPage.value < totalPages.value) currentPage.value++;
        };

        const prevPage = () => {
            if (currentPage.value > 1) currentPage.value--;
        };

        const toggleApproval = async (id) => {
            try {
                const response = await fetch(`/api/admin/reviews/${id}/toggle`, {
                    method: 'POST'
                });
                if (response.ok) {
                    const review = reviews.value.find(r => r.id === id);
                    if (review) {
                        review.isApproved = !review.isApproved;
                        showNotification(review.isApproved ? "L'avis a été publié avec succès." : "L'avis a été masqué.", "success");
                    }
                } else {
                    showNotification("Erreur lors de la mise à jour de l'avis.", "danger");
                }
            } catch (error) {
                showNotification("Erreur de communication avec le serveur.", "danger");
            }
        };

        // NOUVEAU : Fonction confirmDelete au lieu de deleteReview
        const confirmDelete = async () => {
            deleteModal.value.isLoading = true;

            try {
                const response = await fetch(`/api/admin/reviews/${deleteModal.value.reviewId}`, {
                    method: 'DELETE'
                });
                if (response.ok) {
                    reviews.value = reviews.value.filter(r => r.id !== deleteModal.value.reviewId);

                    if (paginatedReviews.value.length === 0 && currentPage.value > 1) {
                        currentPage.value--;
                    }
                    showNotification("L'avis a été définitivement supprimé.", "success");
                    closeDeleteModal();
                } else {
                    showNotification("Erreur lors de la suppression.", "danger");
                    deleteModal.value.isLoading = false;
                }
            } catch (error) {
                showNotification("Erreur de communication avec le serveur.", "danger");
                deleteModal.value.isLoading = false;
            }
        };

        onMounted(fetchReviews);

        return {
            reviews, isLoading, toggleApproval,
            currentPage, totalPages, paginatedReviews, nextPage, prevPage,
            notification, deleteModal, openDeleteModal, closeDeleteModal, confirmDelete // Nouveaux exports
        };
    },

    template: `
        <div class="bg-white p-4 rounded shadow-sm border position-relative">
            <h4 class="mb-4" style="color: var(--vosges-sapin);"></i>Modération des Avis</h4>

            <div v-if="isLoading" class="text-center py-4">
                <div class="spinner-border" style="color: var(--vosges-bois);" role="status"></div>
            </div>

            <div v-else-if="reviews.length === 0" class="alert alert-light border text-center">
                Aucun avis client pour le moment.
            </div>

            <div v-else>
                <div class="table-responsive mb-3">
                    <table class="table table-hover align-middle">
                        <thead class="table-light">
                            <tr>
                                <th>Date</th>
                                <th>Auteur</th>
                                <th>Note</th>
                                <th>Commentaire</th>
                                <th>Statut</th>
                                <th class="text-end">Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr v-for="review in paginatedReviews" :key="review.id">
                                <td class="text-muted small">{{ review.date }}</td>
                                <td class="fw-bold">{{ review.authorName }}</td>
                                <td style="color: #ffc107;">
                                    {{ review.rating }}/5 <i class="bi bi-star-fill"></i>
                                </td>
                                <td style="max-width: 250px;">
                                    <div class="text-truncate text-muted" :title="review.comment" style="font-size: 0.9rem;">
                                        {{ review.comment }}
                                    </div>
                                </td>
                                <td>
                                    <span v-if="review.isApproved" class="badge bg-success">En ligne</span>
                                    <span v-else class="badge bg-warning text-dark">En attente</span>
                                </td>
                                <td class="text-end">
                                    <button @click="toggleApproval(review.id)"
                                            class="btn btn-sm text-white me-2"
                                            :style="review.isApproved ? 'background-color: #6c757d;' : 'background-color: var(--vosges-sapin);'"
                                            :title="review.isApproved ? 'Masquer cet avis' : 'Publier cet avis'">
                                        <i class="bi" :class="review.isApproved ? 'bi-eye-slash' : 'bi-check-circle'"></i>
                                    </button>
                                    <button @click="openDeleteModal(review.id)" class="btn btn-sm btn-danger" title="Supprimer définitivement">
                                        <i class="bi bi-trash"></i>
                                    </button>
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>

                <div v-if="totalPages > 1" class="d-flex justify-content-between align-items-center mt-3">
                    <span class="text-muted small">
                        Affichage page {{ currentPage }} sur {{ totalPages }} ({{ reviews.length }} avis au total)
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

            <div v-if="deleteModal.show" class="modal d-block" tabindex="-1" style="background-color: rgba(0,0,0,0.5); z-index: 1050;">
                <div class="modal-dialog modal-dialog-centered">
                    <div class="modal-content border-0 shadow-lg">
                        <div class="modal-header bg-danger text-white border-0">
                            <h5 class="modal-title">
                                <i class="bi bi-exclamation-triangle-fill me-2"></i> Supprimer l'avis
                            </h5>
                        </div>
                        <div class="modal-body p-4 text-center">
                            <p class="mb-0 fs-5">Êtes-vous sûr de vouloir supprimer cet avis définitivement ?</p>
                            <p class="text-muted small mt-2">Cette action est irréversible.</p>
                        </div>
                        <div class="modal-footer bg-light border-0 justify-content-center">
                            <button type="button" class="btn btn-danger px-4" @click="confirmDelete" :disabled="deleteModal.isLoading">
                                <span v-if="deleteModal.isLoading" class="spinner-border spinner-border-sm me-2"></span>
                                Oui, supprimer
                            </button>
                            <button type="button" class="btn btn-secondary px-4" @click="closeDeleteModal" :disabled="deleteModal.isLoading">Annuler</button>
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
