import { defineComponent, ref, onMounted } from 'vue';

export default defineComponent({
    setup() {
        const activities = ref([]);
        const isLoading = ref(true);
        const error = ref(null);

        const fetchActivities = async () => {
            try {
                const response = await fetch('/api/activities');
                if (response.ok) {
                    activities.value = await response.json();
                } else {
                    error.value = "Impossible de charger le guide pour le moment.";
                }
            } catch (err) {
                error.value = "Erreur de communication avec le serveur.";
            } finally {
                isLoading.value = false;
            }
        };

        onMounted(fetchActivities);

        return { activities, isLoading, error };
    },

    template: `
        <div class="container py-5">
            <div class="text-center mb-5">
                <h2 class="display-5 fw-bold" style="color: var(--vosges-sapin); font-family: 'Playfair Display', serif;">
                    À découvrir dans la région
                </h2>
                <p class="lead text-muted mx-auto" style="max-width: 700px;">
                    Explorez nos recommandations d'activités, de balades et de bonnes adresses pour rendre votre séjour inoubliable.
                </p>
                <hr style="border-color: var(--vosges-bois); opacity: 0.3; width: 100px; margin: 1.5rem auto;">
            </div>

            <div v-if="isLoading" class="text-center py-5">
                <div class="spinner-border" style="color: var(--vosges-sapin);" role="status"></div>
                <p class="mt-3 text-muted">Chargement du guide local...</p>
            </div>

            <div v-else-if="error" class="alert alert-danger text-center shadow-sm" style="border-radius: 12px;">
                <i class="bi bi-exclamation-triangle-fill me-2"></i> {{ error }}
            </div>

            <div v-else-if="activities.length === 0" class="text-center py-5 bg-light rounded" style="border: 1px dashed rgba(0,0,0,0.1);">
                <p class="fs-5 text-muted mb-0">Le guide est en cours de préparation. Revenez bientôt pour découvrir nos recommandations !</p>
            </div>

            <div v-else class="row g-4">
                <div v-for="activity in activities" :key="activity.id" class="col-md-6 col-lg-4 d-flex align-items-stretch">
                    <div class="card border-0 shadow-sm w-100" style="border-radius: 12px; overflow: hidden; transition: transform 0.3s ease, box-shadow 0.3s ease;"
                         onmouseover="this.style.transform='translateY(-5px)'; this.style.boxShadow='0 15px 30px rgba(0,0,0,0.1)';"
                         onmouseout="this.style.transform='translateY(0)'; this.style.boxShadow='0 4px 6px rgba(0,0,0,0.05)';">

                        <div class="position-relative">
                            <img :src="activity.imageUrl" :alt="activity.title" class="card-img-top" style="height: 250px; object-fit: cover;">
                            <div class="position-absolute bottom-0 start-0 w-100 p-3" style="background: linear-gradient(to top, rgba(0,0,0,0.8), transparent);">
                                <h4 class="text-white mb-0 fw-bold" style="font-family: 'Playfair Display', serif; text-shadow: 1px 1px 3px rgba(0,0,0,0.5);">
                                    {{ activity.title }}
                                </h4>
                            </div>
                        </div>

                        <div class="card-body p-4 d-flex flex-column" style="background-color: var(--vosges-brume);">
                            <div v-if="activity.address" class="mb-3 pb-3" style="border-bottom: 1px solid rgba(0,0,0,0.05);">
                                <small class="fw-bold" style="color: var(--vosges-bois);">
                                    <i class="bi bi-geo-alt-fill me-1"></i> {{ activity.address }}
                                </small>
                            </div>

                            <p class="card-text text-muted flex-grow-1" style="line-height: 1.6;">
                                {{ activity.description }}
                            </p>

                            <div v-if="activity.address" class="mt-4 pt-2">
                                <a :href="'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(activity.address)"
                                   target="_blank"
                                   class="btn btn-sm w-100 fw-bold"
                                   style="background-color: white; color: var(--vosges-sapin); border: 1px solid var(--vosges-sapin);">
                                   <i class="bi bi-map me-1"></i> Voir sur la carte
                                </a>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    `
});
