import { defineComponent, ref, computed, onMounted } from 'vue';
import { VueDatePicker } from '@vuepic/vue-datepicker';
import '@vuepic/vue-datepicker/dist/main.min.css';
import { fr } from 'date-fns/locale';

export default defineComponent({
    components: {
        VueDatePicker
    },

    // NOUVEAU : Récupération de l'état de connexion depuis Twig
    props: {
        isLoggedIn: { type: Boolean, default: false }
    },

    setup(props) {
        const floors = ref([]);
        const bookings = ref([]);
        const seasons = ref([]);
        const isLoading = ref(true);
        const selectedFloor = ref(null);
        const dateRange = ref(null);
        const availableServices = ref([]);
        const selectedServices = ref([]);

        const cgvAccepted = ref(false);

        // NOUVEAU : Variables pour la modale et la notification
        const authModal = ref(false);
        const notification = ref({ show: false, message: '', type: 'success' });

        const showNotification = (message, type = 'success') => {
            notification.value = { show: true, message, type };
            setTimeout(() => { notification.value.show = false; }, 4000);
        };

        const displayFloors = computed(() => {
            if (!floors.value.length) return [];
            let list = [...floors.value];

            const totalBasePrice = list.reduce((sum, f) => sum + f.basePrice, 0);
            const totalDeposit = list.reduce((sum, f) => sum + (f.deposit || 0), 0);

            list.push({
                id: 'complet',
                name: 'Le Chalet Complet',
                basePrice: totalBasePrice,
                deposit: totalDeposit
            });
            return list;
        });

        const disabledDates = computed(() => {
            if (!selectedFloor.value) return [];
            let blocked = [];
            bookings.value.forEach(booking => {
                let isConflict = (selectedFloor.value === 'complet') || booking.floors.includes(selectedFloor.value);
                if (isConflict) {
                    let current = new Date(booking.startDate);
                    const end = new Date(booking.endDate);
                    while (current <= end) {
                        blocked.push(new Date(current));
                        current.setDate(current.getDate() + 1);
                    }
                }
            });
            return blocked;
        });

        const totalPrice = computed(() => {
            if (!dateRange.value || dateRange.value.length !== 2 || !selectedFloor.value) return 0;

            const start = new Date(dateRange.value[0]);
            const end = new Date(dateRange.value[1]);
            let total = 0;

            const formula = displayFloors.value.find(f => f.id === selectedFloor.value);
            if (!formula) return 0;

            const basePricePerNight = formula.basePrice;

            for (let d = new Date(start); d < end; d.setDate(d.getDate() + 1)) {
                const currentSeason = seasons.value.find(s => {
                    const seasonStart = new Date(s.startDate);
                    const seasonEnd = new Date(s.endDate);
                    return d >= seasonStart && d <= seasonEnd;
                });
                const modifier = currentSeason ? currentSeason.seasonPrice : 1.0;
                total += (basePricePerNight * modifier);
            }

            const servicesCost = selectedServices.value.reduce((sum, serviceId) => {
                const service = availableServices.value.find(s => s.id === serviceId);
                return sum + (service ? service.price : 0);
            }, 0);

            return total + servicesCost;
        });

        const acomptePrice = computed(() => {
            return (totalPrice.value * 0.30).toFixed(2);
        });

        const cautionPrice = computed(() => {
            if (!selectedFloor.value) return 0;
            const formula = displayFloors.value.find(f => f.id === selectedFloor.value);
            return formula && formula.deposit ? formula.deposit : 0;
        });

        const submitBooking = async () => {
            // NOUVEAU : Vérification de la connexion
            if (!props.isLoggedIn) {
                authModal.value = true;
                return;
            }

            // NOUVEAU : Remplacement de l'alert() par la notification
            if (!cgvAccepted.value) {
                showNotification("Veuillez accepter le règlement intérieur pour continuer.", "danger");
                return;
            }

            if (!dateRange.value || dateRange.value.length !== 2) return;

            const startDate = dateRange.value[0].toISOString().split('T')[0];
            const endDate = dateRange.value[1].toISOString().split('T')[0];

            let floorIds = [];
            if (selectedFloor.value === 'complet') {
                floorIds = floors.value.map(f => f.id);
            } else {
                floorIds = [selectedFloor.value];
            }

            try {
                const btn = document.querySelector('.btn-vosges');
                if (btn) btn.innerHTML = '<span class="spinner-border spinner-border-sm"></span> Redirection vers le paiement...';

                const response = await fetch('/api/reserver', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        startDate: startDate,
                        endDate: endDate,
                        floors: floorIds,
                        services: selectedServices.value
                    })
                });

                const result = await response.json();

                if (response.ok) {
                    if (result.url) {
                        window.location.href = result.url;
                    } else {
                        showNotification("Réservation initiée, mais erreur de redirection Stripe.", "danger");
                        setTimeout(() => window.location.reload(), 2000);
                    }
                } else {
                    if (btn) btn.innerHTML = "Payer l'acompte et Réserver";
                    showNotification("Erreur : " + (result.error || "Une erreur est survenue."), "danger");
                }
            } catch (error) {
                console.error("Erreur lors de la réservation :", error);
                showNotification("Erreur de connexion au serveur.", "danger");
            }
        };

        const minDate = computed(() => {
            const date = new Date();
            date.setDate(date.getDate() + 7);
            return date;
        });

        const fetchServices = async () => {
            try {
                const response = await fetch('/api/services');
                if (response.ok) {
                    const data = await response.json();
                    availableServices.value = data.filter(s => s.isActive);
                }
            } catch (error) {
                console.error("Erreur de chargement des services :", error);
            }
        };

        onMounted(async () => {
            try {
                const response = await fetch('/api/calendrier');
                const data = await response.json();
                floors.value = data.floors;
                bookings.value = data.bookings;

                const seasonRes = await fetch('/api/saisons');
                seasons.value = await seasonRes.json();

                await fetchServices();
            } catch (error) {
                console.error("Erreur API :", error);
            } finally {
                isLoading.value = false;
            }
        });

        // NOUVEAU : Retourner la modale et la notification
        return { floors, bookings, seasons, isLoading, selectedFloor, dateRange, displayFloors, disabledDates, totalPrice, acomptePrice, cautionPrice, cgvAccepted, fr, submitBooking, availableServices, selectedServices, minDate, authModal, notification };
    },

    template: `
        <div class="p-4 p-md-5 rounded shadow-sm position-relative" style="background-color: var(--vosges-brume); color: var(--vosges-roche);">
            <div v-if="isLoading" class="text-center py-5">
                <div class="spinner-border" style="color: var(--vosges-sapin);" role="status"></div>
                <p class="mt-2">Chargement du planning...</p>
            </div>
            <div v-else>
                <h4 class="mb-4 text-center" style="color: var(--vosges-sapin); font-family: 'Playfair Display', serif;">
                    1. Sélectionnez votre formule
                </h4>
                <div class="row g-3 mb-4">
                    <div v-for="floor in displayFloors" :key="floor.id" class="col-md-4">
                        <div class="p-3 border rounded h-100 transition-all text-center bg-white"
                             style="cursor:pointer; transition: all 0.3s ease;"
                             :style="selectedFloor === floor.id ? 'border: 2px solid var(--vosges-bois) !important; transform: scale(1.02); box-shadow: 0 4px 6px rgba(0,0,0,0.05);' : 'border: 1px solid #ddd;'"
                             @click="selectedFloor = floor.id">
                            <h5 style="font-family: 'Playfair Display', serif; color: var(--vosges-sapin);">{{ floor.name }}</h5>
                            <p class="mb-0 fw-bold" style="color: var(--vosges-bois); font-size: 1.1rem;">{{ floor.basePrice }}€ <small class="text-muted fw-normal" style="font-size: 0.9rem;">/nuit standard</small></p>

                            <small v-if="floor.deposit > 0" class="text-muted d-block mt-2">Caution: {{ floor.deposit }}€</small>
                        </div>
                    </div>
                </div>

                <div v-if="selectedFloor" class="mt-5 text-center">
                    <h4 class="mb-4" style="color: var(--vosges-sapin); font-family: 'Playfair Display', serif;">
                        2. Vos dates de séjour
                    </h4>

                    <div class="d-flex justify-content-center w-100 mb-4">
                        <div style="background: white; border-radius: 8px; padding: 10px; box-shadow: 0 4px 15px rgba(0,0,0,0.05);">
                            <VueDatePicker
                                v-model="dateRange"
                                range inline auto-apply
                                :enable-time-picker="false"
                                :disabled-dates="disabledDates"
                                :locale="fr"
                                :min-date="minDate"
                            />
                        </div>
                    </div>

                    <div v-if="dateRange && dateRange.length === 2 && availableServices.length > 0" class="mt-4 p-4 text-start bg-white rounded shadow-sm" style="max-width: 600px; margin: 0 auto; border: 1px solid rgba(0,0,0,0.05);">
                        <h4 class="mb-3" style="color: var(--vosges-sapin); font-family: 'Playfair Display', serif;">Options supplémentaires</h4>

                        <div v-for="service in availableServices" :key="service.id" class="form-check mt-3 border-bottom pb-2">
                            <input class="form-check-input shadow-none" type="checkbox" :id="'service-' + service.id" :value="service.id" v-model="selectedServices" style="cursor: pointer; border-color: var(--vosges-bois);">
                            <label class="form-check-label d-flex justify-content-between w-100" :for="'service-' + service.id" style="cursor: pointer;">
                                <span>
                                    <strong style="color: var(--vosges-roche);">{{ service.name }}</strong>
                                    <small v-if="service.description" class="text-muted d-block">{{ service.description }}</small>
                                </span>
                                <span class="fw-bold" style="color: var(--vosges-bois);">+ {{ service.price }} €</span>
                            </label>
                        </div>
                    </div>

                    <div v-if="dateRange && dateRange.length === 2" class="mt-5 p-4 p-md-5 bg-white text-center" style="border: 1px solid rgba(0,0,0,0.05); box-shadow: 0 10px 30px rgba(0,0,0,0.03);">

                        <p class="text-uppercase mb-2" style="font-size: 0.85rem; letter-spacing: 1px; color: var(--vosges-roche);">
                            Montant total du séjour : <span class="text-decoration-line-through opacity-75">{{ totalPrice }} €</span>
                        </p>

                        <h3 class="mb-3" style="color: var(--vosges-sapin); font-family: 'Playfair Display', serif;">
                            Acompte à régler (30%) : <span style="color: var(--vosges-bois);">{{ acomptePrice }} €</span>
                        </h3>

                        <div v-if="cautionPrice > 0" class="p-3 mb-4 rounded" style="background-color: rgba(156, 111, 68, 0.1); display: inline-block; border: 1px dashed var(--vosges-bois);">
                            <h5 class="mb-1" style="color: var(--vosges-bois);">
                                <i class="bi bi-shield-lock me-1"></i> Caution de garantie : {{ cautionPrice }} €
                            </h5>
                            <small class="text-muted" style="font-size: 0.85rem;">
                                Cette somme sera ajoutée à votre paiement d'aujourd'hui et restituée après votre séjour.
                            </small>
                        </div>

                        <hr style="border-color: var(--vosges-bois); opacity: 0.2; width: 50%; margin: 0 auto 2rem auto;">

                        <div class="d-flex justify-content-center mb-4">
                            <div class="form-check text-start" style="max-width: 500px;">
                                <input class="form-check-input shadow-none" type="checkbox" v-model="cgvAccepted" id="cgvCheck" style="cursor: pointer; border-color: var(--vosges-bois); margin-top: 0.35rem;">
                                <label class="form-check-label" for="cgvCheck" style="cursor: pointer; font-size: 0.95rem; color: var(--vosges-roche);">
                                    J'ai lu et j'accepte le <a href="/reglement" target="_blank" style="color: var(--vosges-bois); text-decoration: underline;">règlement intérieur</a> (capacité, non-fumeur, etc.) et les conditions d'annulation.
                                </label>
                            </div>
                        </div>

                        <button @click="submitBooking"
                                :disabled="!cgvAccepted"
                                class="btn btn-vosges px-5 py-3 fw-bold"
                                :style="!cgvAccepted ? 'opacity: 0.4; cursor: not-allowed; filter: grayscale(30%);' : 'box-shadow: 0 4px 15px rgba(156, 111, 68, 0.3);'">
                            Payer {{ (parseFloat(acomptePrice) + parseFloat(cautionPrice)).toFixed(2) }} €
                        </button>

                    </div>
                </div>
                <div v-else class="text-center p-5 mt-4 border rounded" style="border-color: rgba(0,0,0,0.1) !important; border-style: dashed !important;">
                    <p class="mb-0 text-muted fs-5">Veuillez choisir une formule pour voir les dates disponibles.</p>
                </div>
            </div>

            <!-- NOUVEAU : Modale Authentification -->
            <div v-if="authModal" class="modal d-block" style="background-color: rgba(0,0,0,0.6); z-index: 1060;">
                <div class="modal-dialog modal-dialog-centered">
                    <div class="modal-content p-4 text-center border-0 shadow">
                        <h4 class="mb-3" style="color: var(--vosges-sapin);">Connexion nécessaire</h4>
                        <p class="text-muted">Pour valider votre réservation et accéder au paiement sécurisé, veuillez vous connecter à votre espace client.</p>
                        <div class="d-grid gap-2 mt-3">
                            <a href="/login" class="btn text-white py-2" style="background-color: var(--vosges-sapin);">Se connecter</a>
                            <a href="/inscription" class="btn btn-outline-secondary py-2">Créer un compte</a>
                            <button @click="authModal = false" class="btn btn-link text-muted mt-2">Annuler</button>
                        </div>
                    </div>
                </div>
            </div>

            <!-- NOUVEAU : Notification Toast (remplace les alert()) -->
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
