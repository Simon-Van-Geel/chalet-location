import { defineComponent, ref, computed, onMounted, watch } from 'vue';

export default defineComponent({
    setup() {
        const images = ref([]);
        const floors = ref([]);
        const isLoading = ref(true);
        const isUploading = ref(false);

        const selectedFile = ref(null);
        const altText = ref('');
        const selectedFloorId = ref('');
        const fileInput = ref(null);

        const floorFilter = ref('');

        // --- NOUVEAU : Variables pour la pagination ---
        const currentPage = ref(1);
        const itemsPerPage = 12; // 12 est idéal pour les grilles (multiple de 3 et 4)

        // --- NOUVEAU : Système de Notification (Toast) ---
        const notification = ref({ show: false, message: '', type: 'success' });
        const showNotification = (message, type = 'success') => {
            notification.value = { show: true, message, type };
            setTimeout(() => { notification.value.show = false; }, 4000);
        };

        // --- NOUVEAU : Système de Modale pour la suppression ---
        const deleteModal = ref({ show: false, imageId: null, isLoading: false });

        const openDeleteModal = (id) => {
            deleteModal.value = { show: true, imageId: id, isLoading: false };
        };

        const closeDeleteModal = () => {
            deleteModal.value.show = false;
        };

        const fetchFloors = async () => {
            try {
                const response = await fetch('/api/calendrier');
                if (response.ok) {
                    const data = await response.json();
                    floors.value = data.floors;
                }
            } catch (error) {
                console.error("Erreur de chargement des étages :", error);
            }
        };

        const fetchGallery = async () => {
            try {
                const response = await fetch('/api/gallery');
                if (response.ok) {
                    images.value = await response.json();
                }
            } catch (error) {
                console.error("Erreur de chargement de la galerie :", error);
            } finally {
                isLoading.value = false;
            }
        };

        const filteredImages = computed(() => {
            if (floorFilter.value === '') {
                return images.value;
            }
            if (floorFilter.value === 'none') {
                return images.value.filter(img => img.floorId === null);
            }
            return images.value.filter(img => img.floorId === floorFilter.value);
        });

        // --- NOUVEAU : Remise à 1 de la page si on change le filtre ---
        watch(floorFilter, () => {
            currentPage.value = 1;
        });

        // --- NOUVEAU : Logique de pagination ---
        const totalPages = computed(() => {
            return Math.ceil(filteredImages.value.length / itemsPerPage) || 1;
        });

        const paginatedImages = computed(() => {
            const start = (currentPage.value - 1) * itemsPerPage;
            const end = start + itemsPerPage;
            return filteredImages.value.slice(start, end);
        });

        const nextPage = () => {
            if (currentPage.value < totalPages.value) currentPage.value++;
        };

        const prevPage = () => {
            if (currentPage.value > 1) currentPage.value--;
        };

        const onFileChange = (event) => {
            selectedFile.value = event.target.files[0];
        };

        const uploadPhoto = async () => {
            if (!selectedFile.value) {
                showNotification("Veuillez sélectionner une image.", "danger");
                return;
            }

            isUploading.value = true;

            const formData = new FormData();
            formData.append('photo', selectedFile.value);
            formData.append('altText', altText.value);

            if (selectedFloorId.value) {
                formData.append('floorId', selectedFloorId.value);
            }

            try {
                const response = await fetch('/api/admin/gallery/upload', {
                    method: 'POST',
                    body: formData
                });

                if (response.ok) {
                    const result = await response.json();
                    showNotification(result.message || "Image ajoutée avec succès.", "success");

                    await fetchGallery();

                    altText.value = '';
                    selectedFloorId.value = '';
                    selectedFile.value = null;
                    if (fileInput.value) fileInput.value.value = '';
                } else {
                    const error = await response.json();
                    showNotification(error.error || "Erreur lors de l'envoi.", "danger");
                }
            } catch (error) {
                showNotification("Erreur de connexion au serveur.", "danger");
            } finally {
                isUploading.value = false;
            }
        };

        const confirmDelete = async () => {
            deleteModal.value.isLoading = true;

            try {
                const response = await fetch(`/api/admin/gallery/${deleteModal.value.imageId}`, {
                    method: 'DELETE'
                });

                if (response.ok) {
                    const result = await response.json();
                    showNotification(result.message || "Image supprimée avec succès.", "success");

                    await fetchGallery();

                    // Ajustement de la pagination si la page se vide
                    if (paginatedImages.value.length === 0 && currentPage.value > 1) {
                        currentPage.value--;
                    }

                    closeDeleteModal();
                } else {
                    const error = await response.json();
                    showNotification(error.error || "Erreur lors de la suppression.", "danger");
                    deleteModal.value.isLoading = false;
                }
            } catch (error) {
                showNotification("Erreur de communication avec le serveur.", "danger");
                deleteModal.value.isLoading = false;
            }
        };

        onMounted(() => {
            fetchGallery();
            fetchFloors();
        });

        return {
            images, floors, isLoading, isUploading,
            altText, selectedFloorId, fileInput, onFileChange, uploadPhoto,
            floorFilter, filteredImages,
            currentPage, totalPages, paginatedImages, nextPage, prevPage,
            notification, deleteModal, openDeleteModal, closeDeleteModal, confirmDelete
        };
    },

    template: `
        <div class="bg-white p-4 rounded shadow-sm border position-relative">
            <h3 class="mb-4" style="color: var(--vosges-sapin);"></i>Ajouter une photo</h3>

            <form @submit.prevent="uploadPhoto" class="mb-5 p-3 bg-light rounded border">
                <div class="row align-items-end">
                    <div class="col-md-3 mb-3 mb-md-0">
                        <label class="form-label fw-bold">Sélectionnez une image</label>
                        <input type="file" class="form-control" @change="onFileChange" ref="fileInput" accept="image/jpeg, image/png, image/webp" required>
                    </div>

                    <div class="col-md-3 mb-3 mb-md-0">
                        <label class="form-label fw-bold">Étage (Optionnel)</label>
                        <select class="form-select" v-model="selectedFloorId">
                            <option value="">Tous les étages / Extérieur</option>
                            <option v-for="floor in floors" :key="floor.id" :value="floor.id">
                                {{ floor.name }}
                            </option>
                        </select>
                    </div>

                    <div class="col-md-4 mb-3 mb-md-0">
                        <label class="form-label fw-bold">Texte (Optionnel)</label>
                        <input type="text" class="form-control" v-model="altText" placeholder="Laissé vide = géré auto">
                    </div>

                    <div class="col-md-2">
                        <button type="submit" class="btn text-white w-100" style="background-color: var(--vosges-sapin);" :disabled="isUploading">
                            <span v-if="isUploading" class="spinner-border spinner-border-sm"></span>
                            {{ isUploading ? 'Envoi...' : 'Ajouter' }}
                        </button>
                    </div>
                </div>
            </form>

            <hr class="mb-4">

            <div class="d-flex flex-column flex-md-row justify-content-between align-items-md-center mb-4 gap-3">
                <h3 class="mb-0" style="color: var(--vosges-sapin);">Photos actuelles</h3>

                <div style="width: 100%; max-width: 300px;">
                    <select class="form-select" v-model="floorFilter">
                        <option value="">Toutes les photos</option>
                        <option value="none">Sans étage (Extérieur / Général)</option>
                        <option v-for="floor in floors" :key="floor.id" :value="floor.id">
                            {{ floor.name }} uniquement
                        </option>
                    </select>
                </div>
            </div>

            <div v-if="isLoading" class="text-center py-5">
                <div class="spinner-border text-success" role="status"></div>
            </div>

            <div v-else-if="images.length === 0" class="alert alert-info">
                La galerie est vide. Ajoutez votre première photo ci-dessus !
            </div>

            <div v-else-if="filteredImages.length === 0" class="alert alert-secondary text-center">
                Aucune photo trouvée pour cet étage.
            </div>

            <div v-else>
                <div class="row g-3">
                    <!-- NOUVEAU : On boucle sur paginatedImages -->
                    <div v-for="img in paginatedImages" :key="img.id" class="col-6 col-md-4 col-lg-3">
                        <div class="card h-100 shadow-sm border-0">
                            <div style="position: absolute; top: 10px; right: 10px;">
                                <span class="badge bg-dark bg-opacity-75">
                                    {{ img.floorName }}
                                </span>
                            </div>
                            <img :src="img.url" :alt="img.altText" class="card-img-top" style="height: 150px; object-fit: cover;">
                            <div class="card-body p-2 d-flex justify-content-between align-items-center">
                                <small class="text-muted text-truncate" :title="img.altText" style="max-width: 75%;">
                                    {{ img.altText || 'Sans description' }}
                                </small>
                                <button @click="openDeleteModal(img.id)" class="btn btn-sm btn-outline-danger border-0" title="Supprimer la photo">
                                    <i class="bi bi-trash"></i>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- NOUVEAU : Contrôles de pagination -->
                <div v-if="totalPages > 1" class="d-flex justify-content-between align-items-center mt-4 border-top pt-3">
                    <span class="text-muted small">
                        Affichage page {{ currentPage }} sur {{ totalPages }} ({{ filteredImages.length }} photos)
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

            <!-- NOUVEAU : Modale de confirmation de suppression -->
            <div v-if="deleteModal.show" class="modal d-block" tabindex="-1" style="background-color: rgba(0,0,0,0.5); z-index: 1050;">
                <div class="modal-dialog modal-dialog-centered">
                    <div class="modal-content border-0 shadow-lg">
                        <div class="modal-header bg-danger text-white border-0">
                            <h5 class="modal-title">
                                <i class="bi bi-exclamation-triangle-fill me-2"></i> Supprimer la photo
                            </h5>
                        </div>
                        <div class="modal-body p-4 text-center">
                            <p class="mb-0 fs-5">Êtes-vous sûr de vouloir supprimer cette photo ?</p>
                            <p class="text-muted small mt-2">Cette action supprimera également le fichier du serveur de manière irréversible.</p>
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
