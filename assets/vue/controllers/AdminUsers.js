import { defineComponent, ref, computed, onMounted, watch } from 'vue';

export default defineComponent({
    setup() {
        const users = ref([]);
        const isLoading = ref(true);
        const searchQuery = ref('');

        // --- NOUVEAU : Système de Notification (Toast) ---
        const notification = ref({ show: false, message: '', type: 'success' });
        const showNotification = (message, type = 'success') => {
            notification.value = { show: true, message, type };
            setTimeout(() => { notification.value.show = false; }, 4000);
        };

        // --- NOUVEAU : Système de Modale pour l'action (Bannir/Réactiver) ---
        const actionModal = ref({ show: false, user: null, isLoading: false });

        const openActionModal = (user) => {
            actionModal.value = { show: true, user: user, isLoading: false };
        };

        const closeActionModal = () => {
            actionModal.value.show = false;
        };

        const currentPage = ref(1);
        const itemsPerPage = 10;

        const fetchUsers = async () => {
            try {
                const response = await fetch('/api/admin/users');
                if (response.ok) {
                    users.value = await response.json();
                }
            } catch (error) {
                console.error("Erreur chargement utilisateurs :", error);
            } finally {
                isLoading.value = false;
            }
        };

        // Remplacement de toggleActive par confirmToggleActive
        const confirmToggleActive = async () => {
            const user = actionModal.value.user;
            actionModal.value.isLoading = true;

            try {
                const response = await fetch(`/api/admin/users/${user.id}/toggle-active`, {
                    method: 'POST'
                });
                const data = await response.json();

                if (response.ok) {
                    showNotification(data.message || (user.isActive ? "Compte désactivé." : "Compte réactivé."), "success");
                    user.isActive = !user.isActive; // Mise à jour visuelle instantanée
                    closeActionModal();
                } else {
                    showNotification(data.error || "Une erreur est survenue.", "danger");
                    actionModal.value.isLoading = false;
                }
            } catch (error) {
                showNotification("Erreur de communication avec le serveur.", "danger");
                actionModal.value.isLoading = false;
            }
        };

        const filteredUsers = computed(() => {
            const query = searchQuery.value.toLowerCase().trim();
            if (!query) return users.value;

            return users.value.filter(u =>
                u.first_name.toLowerCase().includes(query) ||
                u.last_name.toLowerCase().includes(query) ||
                u.email.toLowerCase().includes(query)
            );
        });

        watch(searchQuery, () => {
            currentPage.value = 1;
        });

        const totalPages = computed(() => {
            return Math.ceil(filteredUsers.value.length / itemsPerPage) || 1;
        });

        const paginatedUsers = computed(() => {
            const start = (currentPage.value - 1) * itemsPerPage;
            const end = start + itemsPerPage;
            return filteredUsers.value.slice(start, end);
        });

        const nextPage = () => {
            if (currentPage.value < totalPages.value) currentPage.value++;
        };

        const prevPage = () => {
            if (currentPage.value > 1) currentPage.value--;
        };

        onMounted(fetchUsers);

        return {
            users, isLoading, searchQuery, filteredUsers,
            currentPage, totalPages, paginatedUsers, nextPage, prevPage,
            notification, actionModal, openActionModal, closeActionModal, confirmToggleActive
        };
    },

    template: `
        <div class="container-fluid py-3 position-relative">
            <h3 class="mb-4" style="color: var(--vosges-sapin);"></i>Gestion des Utilisateurs</h3>

            <div class="bg-light p-3 rounded border mb-4 shadow-sm">
                <input type="text" class="form-control" v-model="searchQuery" placeholder="Rechercher un membre par nom, prénom ou email...">
            </div>

            <div class="d-flex justify-content-end mb-2 text-muted">
                <small class="fw-bold">{{ filteredUsers.length }} utilisateur(s) trouvé(s)</small>
            </div>

            <div v-if="isLoading" class="text-center py-5">
                <div class="spinner-border text-success" role="status"></div>
            </div>

            <div v-else-if="filteredUsers.length === 0" class="alert alert-info text-center">
                Aucun compte utilisateur ne correspond à votre recherche.
            </div>

            <div v-else>
                <div class="table-responsive shadow-sm rounded border bg-white mb-3">
                    <table class="table table-hover align-middle mb-0">
                        <thead class="table-light">
                            <tr>
                                <th>Nom complet</th>
                                <th>Adresse Email</th>
                                <th>Date d'inscription</th>
                                <th>Dernière connexion</th>
                                <th>Rôle</th>
                                <th>Statut</th>
                                <th class="text-end">Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr v-for="user in paginatedUsers" :key="user.id">
                                <td>
                                    <span class="fw-bold">{{ user.last_name.toUpperCase() }}</span> {{ user.first_name }}
                                </td>
                                <td>{{ user.email }}</td>
                                <td class="text-muted small">{{ user.createdAt }}</td>
                                <td class="small fw-semibold" :class="user.lastLogAt === 'Jamais connecté' ? 'text-muted italic' : 'text-dark'">
                                    {{ user.lastLogAt }}
                                </td>
                                <td>
                                    <span class="badge" :class="user.roles.includes('ROLE_ADMIN') ? 'bg-danger' : 'bg-secondary'">
                                        {{ user.roles.includes('ROLE_ADMIN') ? 'Administrateur' : 'Client' }}
                                    </span>
                                </td>
                                <td>
                                    <span class="badge" :class="user.isActive ? 'bg-success' : 'bg-dark text-white'">
                                        {{ user.isActive ? 'Actif' : 'Banni / Inactif' }}
                                    </span>
                                </td>
                                <td class="text-end">
                                    <button v-if="!user.roles.includes('ROLE_ADMIN')"
                                            @click="openActionModal(user)"
                                            class="btn btn-sm"
                                            :class="user.isActive ? 'btn-outline-danger' : 'btn-success'">
                                        {{ user.isActive ? 'Bannir' : 'Réactiver' }}
                                    </button>
                                    <span v-else class="text-muted small fs-7">Protégé</span>
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>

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

            <!-- NOUVEAU : Modale de confirmation (Dynamique rouge/vert) -->
            <div v-if="actionModal.show" class="modal d-block" tabindex="-1" style="background-color: rgba(0,0,0,0.5); z-index: 1050;">
                <div class="modal-dialog modal-dialog-centered">
                    <div class="modal-content border-0 shadow-lg">
                        <div class="modal-header text-white border-0" :class="actionModal.user.isActive ? 'bg-danger' : 'bg-success'">
                            <h5 class="modal-title">
                                <i class="bi me-2" :class="actionModal.user.isActive ? 'bi-exclamation-triangle-fill' : 'bi-check-circle-fill'"></i>
                                {{ actionModal.user.isActive ? 'Bannir un utilisateur' : 'Réactiver un utilisateur' }}
                            </h5>
                        </div>
                        <div class="modal-body p-4 text-center">
                            <p class="mb-0 fs-5">
                                Voulez-vous vraiment {{ actionModal.user.isActive ? 'bannir/désactiver' : 'réactiver' }} le compte de <strong :class="actionModal.user.isActive ? 'text-danger' : 'text-success'">{{ actionModal.user.first_name }} {{ actionModal.user.last_name }}</strong> ?
                            </p>
                            <p v-if="actionModal.user.isActive" class="text-muted small mt-2">L'utilisateur ne pourra plus se connecter à son espace client.</p>
                        </div>
                        <div class="modal-footer bg-light border-0 justify-content-center">
                            <button type="button" class="btn px-4 text-white" :class="actionModal.user.isActive ? 'btn-danger' : 'btn-success'" @click="confirmToggleActive" :disabled="actionModal.isLoading">
                                <span v-if="actionModal.isLoading" class="spinner-border spinner-border-sm me-2"></span>
                                {{ actionModal.user.isActive ? 'Oui, bannir' : 'Oui, réactiver' }}
                            </button>
                            <button type="button" class="btn btn-secondary px-4" @click="closeActionModal" :disabled="actionModal.isLoading">Annuler</button>
                        </div>
                    </div>
                </div>
            </div>

            <!-- NOUVEAU : Toast de notification -->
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
