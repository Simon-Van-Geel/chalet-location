import { defineComponent, ref, computed, onMounted } from 'vue';

export default defineComponent({
    setup() {
        const messages = ref([]);
        const isLoading = ref(true);

        // --- Variables pour la pagination ---
        const currentPage = ref(1);
        const itemsPerPage = 10; // Nombre de messages par page

        const fetchMessages = async () => {
            try {
                const response = await fetch('/api/admin/contacts');
                if (response.ok) {
                    messages.value = await response.json();
                }
            } catch (error) {
                console.error("Erreur lors de la récupération des messages :", error);
            } finally {
                isLoading.value = false;
            }
        };

        const markAsRead = async (id) => {
            try {
                const response = await fetch(`/api/admin/contacts/${id}/read`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' }
                });
                if (response.ok) {
                    const msg = messages.value.find(m => m.id === id);
                    if (msg) msg.isRead = true;
                }
            } catch (error) {
                console.error("Erreur :", error);
            }
        };

        // --- Logique de pagination ---
        const totalPages = computed(() => {
            return Math.ceil(messages.value.length / itemsPerPage) || 1;
        });

        const paginatedMessages = computed(() => {
            const start = (currentPage.value - 1) * itemsPerPage;
            const end = start + itemsPerPage;
            return messages.value.slice(start, end);
        });

        const nextPage = () => {
            if (currentPage.value < totalPages.value) currentPage.value++;
        };

        const prevPage = () => {
            if (currentPage.value > 1) currentPage.value--;
        };

        onMounted(fetchMessages);

        return {
            messages, isLoading, markAsRead,
            currentPage, totalPages, paginatedMessages, nextPage, prevPage
        };
    },

    template: `
        <div class="bg-white p-4 rounded shadow-sm border">
            <h4 class="mb-4" style="color: var(--vosges-sapin);"></i>Messagerie</h4>

            <div v-if="isLoading" class="text-center py-5">
                <div class="spinner-border text-success" role="status"></div>
            </div>

            <div v-else-if="messages.length === 0" class="alert alert-info">
                Aucun message reçu pour le moment.
            </div>

            <div v-else>
                <div class="list-group list-group-flush mb-3">
                    <!-- NOUVEAU : On boucle sur paginatedMessages -->
                    <div v-for="msg in paginatedMessages" :key="msg.id"
                         class="list-group-item p-4 mb-3 border rounded shadow-sm transition-all"
                         :style="!msg.isRead ? 'border-left: 5px solid var(--vosges-bois) !important; background-color: #f8f9fa;' : ''">

                        <div class="d-flex w-100 justify-content-between align-items-start mb-2">
                            <div>
                                <h5 class="mb-1 fw-bold" style="color: var(--vosges-sapin);">{{ msg.subject }}</h5>
                                <p class="text-muted mb-0" style="font-size: 0.9rem;">
                                    <strong>De :</strong> {{ msg.email }}
                                </p>
                            </div>
                            <small class="text-muted">{{ msg.createdAt }}</small>
                        </div>

                        <p class="my-3" style="white-space: pre-wrap; color: var(--vosges-roche);">{{ msg.content }} </p>

                        <div class="text-end mt-2">
                            <button v-if="!msg.isRead" @click="markAsRead(msg.id)" class="btn btn-sm btn-vosges text-white" style="background-color: var(--vosges-sapin);">
                                Marquer comme lu
                            </button>
                            <span v-else class="badge bg-light text-muted border">Message lu</span>
                        </div>
                    </div>
                </div>

                <!-- NOUVEAU : Contrôles de pagination -->
                <div v-if="totalPages > 1" class="d-flex justify-content-between align-items-center mt-3">
                    <span class="text-muted small">
                        Affichage page {{ currentPage }} sur {{ totalPages }} ({{ messages.length }} messages au total)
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
        </div>
    `
});
