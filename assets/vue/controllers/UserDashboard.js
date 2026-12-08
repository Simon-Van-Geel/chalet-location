import { defineComponent, ref, onMounted } from 'vue';
import { VueDatePicker } from '@vuepic/vue-datepicker';
import '@vuepic/vue-datepicker/dist/main.min.css';
import { fr } from 'date-fns/locale';

export default defineComponent({
    components: {
        VueDatePicker
    },

    setup() {
        const activeTab = ref('reservations');

        const bookings = ref([]);
        const isLoading = ref(true);
        const error = ref(null);
        const isPaying = ref(false);

        const prenom = ref('');
        const nom = ref('');
        const email = ref('');
        const motDePasse = ref('');
        const successMessage = ref('');
        const errorMessage = ref('');
        const isSaving = ref(false);

        // --- LOGIQUE D'EXTENSION DE SÉJOUR (AVANT / APRÈS) ---
        const extendingBooking = ref(null);
        const extensionType = ref('after'); // 'before' ou 'after'
        const newDate = ref(null);
        const isExtending = ref(false);
        const extendError = ref('');
        const extendSuccess = ref('');

        const openExtendModal = (booking) => {
            extendingBooking.value = booking;
            extensionType.value = 'after';
            newDate.value = null;
            extendError.value = '';
            extendSuccess.value = '';
        };

        // Calcule les dates min et max selon le choix du client
        // Calcule les dates min et max selon le choix du client
        const getExtensionLimits = (booking, type) => {
            const [sDay, sMonth, sYear] = booking.startDate.split('/');
            const [eDay, eMonth, eYear] = booking.endDate.split('/');
            const startDate = new Date(sYear, sMonth - 1, sDay);
            const endDate = new Date(eYear, eMonth - 1, eDay);

            // NOUVEAU : On définit la limite stricte des 7 jours
            const limit7Days = new Date();
            limit7Days.setHours(0, 0, 0, 0);
            limit7Days.setDate(limit7Days.getDate() + 7);

            if (type === 'before') {
                const maxDate = new Date(startDate);
                maxDate.setDate(maxDate.getDate() - 1);

                // Au lieu de 'today', la date minimum est maintenant 'limit7Days'
                return { min: limit7Days, max: maxDate };
            } else {
                const minDate = new Date(endDate);
                minDate.setDate(minDate.getDate() + 1);

                // Si la fin du séjour est dans moins de 7 jours, on force les 7 jours minimum
                const finalMinDate = minDate > limit7Days ? minDate : limit7Days;
                return { min: finalMinDate, max: null };
            }
        };

        const submitExtension = async () => {
            if (!newDate.value || !extendingBooking.value) return;

            isExtending.value = true;
            extendError.value = '';
            extendSuccess.value = '';

            const formattedDate = newDate.value.toISOString().split('T')[0];

            // On prépare le bon paramètre selon qu'on avance l'arrivée ou retarde le départ
            const payload = extensionType.value === 'before'
                ? { newStartDate: formattedDate }
                : { newEndDate: formattedDate };

            try {
                const response = await fetch(`/api/reservations/${extendingBooking.value.id}/prolonger`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });

                const result = await response.json();

                if (response.ok && result.url) {
                    extendSuccess.value = "Redirection vers le paiement sécurisé...";
                    window.location.href = result.url; // Redirige vers Stripe
                } else {
                    extendError.value = result.error || 'Erreur lors de la modification.';
                }

            } catch (err) {
                extendError.value = 'Erreur de communication avec le serveur.';
            } finally {
                isExtending.value = false;
            }
        };

        // --- PARTIE RÉSERVATIONS ET PAIEMENT ---
        const fetchMyBookings = async () => {
            try {
                const response = await fetch('/api/mes-reservations');

                if (response.status === 403) {
                    window.location.href = '/login';
                    return;
                }

                if (!response.ok) throw new Error("Erreur lors de la récupération des données.");

                const rawBookings = await response.json();

                const today = new Date();
                today.setHours(0, 0, 0, 0);

                bookings.value = rawBookings.map(booking => {
                    const [day, month, year] = booking.endDate.split('/');
                    const endDateObj = new Date(year, month - 1, day);

                    if (booking.status === 'CONFIRMEE' && endDateObj < today) {
                        booking.status = 'TERMINEE';
                    }

                    // On utilise le VRAI acompte enregistré en base. S'il n'existe pas (anciennes réservations de test), on calcule 30% en plan de secours.
                    booking.initialDeposit = booking.depositAmount ? parseFloat(booking.depositAmount) : (booking.totalPrice * 0.3);

                    return booking;
                });

            } catch (err) {
                error.value = err.message;
            } finally {
                isLoading.value = false;
            }
        };

        const getBadgeStyle = (status) => {
            switch (status) {
                case 'ACOMPTE_PAYE': return 'background-color: var(--vosges-bois); color: white;';
                case 'CONFIRMEE': return 'background-color: var(--vosges-sapin); color: white;';
                case 'EN_ATTENTE': return 'background-color: #f39c12; color: white;';
                case 'ANNULEE': return 'background-color: #e74c3c; color: white;';
                case 'TERMINEE': return 'background-color: var(--vosges-brume); color: var(--vosges-roche); border: 1px solid rgba(0,0,0,0.1);';
                default: return 'background-color: var(--vosges-roche); color: white;';
            }
        };

        const getStatusLabel = (status) => {
            switch (status) {
                case 'ACOMPTE_PAYE': return 'Acompte Payé';
                case 'CONFIRMEE': return 'Totalité Payée';
                case 'EN_ATTENTE': return 'En Attente';
                case 'ANNULEE': return 'Annulée';
                case 'TERMINEE': return 'Séjour Terminé';
                default: return status;
            }
        };

        const payBalance = async (id) => {
            isPaying.value = true;
            try {
                const response = await fetch(`/api/reserver/${id}/payer-solde`, {
                    method: 'POST'
                });

                const result = await response.json();

                if (response.ok && result.url) {
                    window.location.href = result.url;
                } else {
                    alert("Erreur : " + (result.error || "Impossible d'initier le paiement du solde."));
                }
            } catch (err) {
                alert("Erreur de connexion au serveur.");
            } finally {
                isPaying.value = false;
            }
        };

        // --- PARTIE PROFIL ---
        const fetchProfileData = async () => {
            try {
                const response = await fetch('/api/profil');
                if (response.ok) {
                    const data = await response.json();
                    prenom.value = data.first_name;
                    nom.value = data.last_name;
                    email.value = data.email;
                }
            } catch (err) {
                console.error("Erreur de chargement du profil :", err);
            }
        };

        const updateProfile = async () => {
            isSaving.value = true;
            errorMessage.value = '';
            successMessage.value = '';

            try {
                const response = await fetch('/api/profil/modifier', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        first_name: prenom.value,
                        last_name: nom.value,
                        email: email.value,
                        password: motDePasse.value
                    })
                });

                const result = await response.json();

                if (response.ok) {
                    successMessage.value = result.message;
                    motDePasse.value = '';
                    setTimeout(() => successMessage.value = '', 4000);
                } else {
                    errorMessage.value = result.error || "Une erreur est survenue.";
                }
            } catch (err) {
                errorMessage.value = "Erreur de communication avec le serveur.";
            } finally {
                isSaving.value = false;
            }
        };

        onMounted(() => {
            fetchMyBookings();
            fetchProfileData();

            const urlParams = new URLSearchParams(window.location.search);
            if (urlParams.get('tab') === 'profil') {
                activeTab.value = 'profil';
            }
        });

        return {
            activeTab, bookings, isLoading, error, isPaying,
            getBadgeStyle, getStatusLabel, payBalance,
            prenom, nom, email, motDePasse, successMessage, errorMessage, isSaving, updateProfile,
            extendingBooking, newDate, extensionType, isExtending, extendError, extendSuccess, fr, getExtensionLimits, openExtendModal, submitExtension
        };
    },

    template: `
        <div class="container py-5">
            <h2 class="mb-4" style="color: var(--vosges-sapin); font-family: 'Playfair Display', serif;">
                Mon Espace Client
            </h2>

            <ul class="nav nav-tabs mb-4">
                <li class="nav-item">
                    <a class="nav-link fw-bold"
                       :class="{ active: activeTab === 'reservations' }"
                       @click.prevent="activeTab = 'reservations'"
                       href="#"
                       :style="activeTab === 'reservations' ? 'color: var(--vosges-sapin); border-bottom: 2px solid var(--vosges-sapin);' : 'color: #6c757d;'">
                         <i class="bi bi-calendar-check me-1"></i> Mes Réservations
                    </a>
                </li>
                <li class="nav-item">
                    <a class="nav-link fw-bold"
                       :class="{ active: activeTab === 'profil' }"
                       @click.prevent="activeTab = 'profil'"
                       href="#"
                       :style="activeTab === 'profil' ? 'color: var(--vosges-sapin); border-bottom: 2px solid var(--vosges-sapin);' : 'color: #6c757d;'">
                        <i class="bi bi-gear me-1"></i> Mes Informations
                    </a>
                </li>
            </ul>

            <div class="p-2">

                <div v-if="activeTab === 'reservations'">
                    <div v-if="isLoading" class="text-center py-5">
                        <div class="spinner-border text-primary" role="status"></div>
                        <p class="mt-2">Récupération de vos séjours...</p>
                    </div>

                    <div v-else-if="error" class="alert alert-danger">
                        {{ error }}
                    </div>

                    <div v-else>
                        <div v-if="bookings.length === 0" class="text-center p-5 border rounded bg-light">
                            <p class="fs-5 text-muted">Vous n'avez pas encore effectué de réservation.</p>
                            <a href="/" class="btn btn-vosges mt-3">Découvrir le chalet</a>
                        </div>

                        <div v-else class="row g-4">
                            <div v-for="booking in bookings" :key="booking.id" class="col-12">
                                <div class="card shadow-sm border-0 mb-4" style="border-radius: 12px; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,0.03) !important;">
                                    <div class="card-body p-4 p-md-5">
                                        <div class="d-flex justify-content-between align-items-start mb-4 pb-3" style="border-bottom: 1px solid rgba(0,0,0,0.05);">
                                            <div>
                                                <h4 class="mb-1" style="color: var(--vosges-sapin); font-family: 'Playfair Display', serif;">
                                                    Séjour du {{ booking.startDate }} au {{ booking.endDate }}
                                                </h4>
                                                <p class="text-muted small mb-0" style="letter-spacing: 0.5px;">Réservé le {{ booking.createdAt }}</p>
                                            </div>
                                            <span class="badge px-3 py-2 shadow-sm" :style="getBadgeStyle(booking.status)" style="font-weight: 500; letter-spacing: 1px; border-radius: 30px;">
                                                {{ getStatusLabel(booking.status) }}
                                            </span>
                                        </div>

                                        <div class="row align-items-end">

                                            <div class="col-md-5 mb-4 mb-md-0">
                                                <p class="text-uppercase mb-2 text-muted" style="font-size: 0.8rem; letter-spacing: 1px;">Formule choisie</p>
                                                <div>
                                                    <span v-for="floor in booking.floors" :key="floor"
                                                          class="d-inline-block px-3 py-2 me-2 mb-2"
                                                          style="background-color: var(--vosges-brume); color: var(--vosges-sapin); border: 1px solid rgba(0,0,0,0.05); border-radius: 6px; font-size: 0.9rem;">
                                                        {{ floor }}
                                                    </span>
                                                </div>
                                            </div>

                                            <div class="col-md-7 text-md-end">
                                                <div class="ps-md-4" style="border-left: 1px solid rgba(0,0,0,0.03);">

                                                    <p class="text-uppercase mb-1" style="font-size: 0.85rem; letter-spacing: 1px; color: var(--vosges-roche);">
                                                        Prix total du séjour : <span class="fw-bold">{{ booking.totalPrice }} €</span>
                                                    </p>

                                                    <div v-if="booking.status === 'ACOMPTE_PAYE'" class="mt-4">
                                                        <p class="text-uppercase mb-2" style="font-size: 0.8rem; color: #198754; letter-spacing: 1px;">
                                                            <i class="bi bi-check2-circle"></i> Acompte réglé : {{ booking.initialDeposit.toFixed(2) }} €
                                                        </p>

                                                        <h3 class="mb-3" style="color: var(--vosges-sapin); font-family: 'Playfair Display', serif;">
                                                            Reste à payer : <span style="color: var(--vosges-bois);">{{ (booking.totalPrice - booking.initialDeposit).toFixed(2) }} €</span>
                                                        </h3>

                                                        <button v-if="booking.status === 'ACOMPTE_PAYE'"
                                                                @click="openExtendModal(booking)"
                                                                class="btn btn-sm btn-outline-success w-100 w-md-auto mt-2 me-md-2"
                                                                style="border-radius: 6px;">
                                                            <i class="bi bi-calendar-plus"></i> Modifier les dates
                                                        </button>

                                                        <button @click="payBalance(booking.id)" :disabled="isPaying" class="btn btn-vosges px-4 py-3 w-100 w-md-auto mt-2" style="box-shadow: 0 4px 15px rgba(156, 111, 68, 0.25); border-radius: 6px;">
                                                            <span v-if="isPaying" class="spinner-border spinner-border-sm me-2"></span>
                                                            Payer le solde
                                                        </button>

                                                        <!-- OUTIL CALENDRIER DE PROLONGATION -->
                                                        <div v-if="extendingBooking && extendingBooking.id === booking.id" class="mt-4 p-4 text-start" style="background-color: var(--vosges-brume); border-radius: 12px; border: 1px solid rgba(0,0,0,0.05);">
                                                            <h6 style="color: var(--vosges-sapin); font-family: 'Playfair Display', serif; font-size: 1.1rem;">Ajouter des nuits au séjour</h6>

                                                            <div v-if="extendError" class="alert alert-danger py-2 small fw-bold">{{ extendError }}</div>
                                                            <div v-if="extendSuccess" class="alert alert-success py-2 small fw-bold">{{ extendSuccess }}</div>

                                                            <div v-if="!extendSuccess">
                                                                <div class="mb-3">
                                                                    <div class="form-check form-check-inline">
                                                                        <input class="form-check-input" type="radio" v-model="extensionType" value="before" id="typeBefore" @change="newDate = null">
                                                                        <label class="form-check-label small fw-bold text-muted" for="typeBefore">Arriver plus tôt</label>
                                                                    </div>
                                                                    <div class="form-check form-check-inline">
                                                                        <input class="form-check-input" type="radio" v-model="extensionType" value="after" id="typeAfter" @change="newDate = null">
                                                                        <label class="form-check-label small fw-bold text-muted" for="typeAfter">Partir plus tard</label>
                                                                    </div>
                                                                </div>

                                                                <label class="form-label small fw-bold mt-2" style="color: var(--vosges-roche);">
                                                                    Sélectionnez votre nouvelle date de {{ extensionType === 'before' ? 'début' : 'fin' }} :
                                                                </label>

                                                                <VueDatePicker
                                                                    v-model="newDate"
                                                                    :enable-time-picker="false"
                                                                    :locale="fr"
                                                                    :min-date="getExtensionLimits(booking, extensionType).min"
                                                                    :max-date="getExtensionLimits(booking, extensionType).max"
                                                                    auto-apply
                                                                    class="mb-3"
                                                                />

                                                                <div class="d-flex flex-wrap gap-2">
                                                                    <button @click="submitExtension" class="btn btn-sm btn-success px-3 fw-bold" :disabled="isExtending || !newDate">
                                                                        <span v-if="isExtending" class="spinner-border spinner-border-sm me-2"></span>
                                                                        Calculer et valider
                                                                    </button>
                                                                    <button @click="extendingBooking = null" class="btn btn-light btn-sm px-3 border fw-bold text-muted">Annuler</button>
                                                                </div>
                                                                <small class="text-muted d-block mt-3" style="font-size: 0.75rem;">
                                                                    Le supplément sera automatiquement calculé et ajouté à votre reste à payer (solde).
                                                                </small>
                                                            </div>
                                                        </div>
                                                    </div>

                                                    <div v-else-if="booking.status === 'CONFIRMEE' || booking.status === 'TERMINEE'" class="mt-4">
                                                        <p class="h4 mb-0" style="color: var(--vosges-sapin); font-family: 'Playfair Display', serif;">
                                                            <i class="bi bi-check-circle" style="color: var(--vosges-bois);"></i> Payé en totalité
                                                        </p>
                                                    </div>

                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <div v-if="activeTab === 'profil'" class="row justify-content-center mt-4">
                    <div class="col-md-8 col-lg-6">
                        <div class="card shadow-sm border-0" style="border-radius: 12px;">
                            <div class="card-body p-4 p-md-5">
                                <h3 class="h5 mb-4 pb-3" style="color: var(--vosges-sapin); border-bottom: 1px solid rgba(0,0,0,0.05);">Modifier mes informations</h3>

                                <div v-if="errorMessage" class="alert alert-danger">{{ errorMessage }}</div>
                                <div v-if="successMessage" class="alert alert-success">{{ successMessage }}</div>

                                <form @submit.prevent="updateProfile">
                                    <div class="row mb-3">
                                        <div class="col-md-6">
                                            <label class="form-label fw-bold" style="color: var(--vosges-roche);">Prénom</label>
                                            <input v-model="prenom" type="text" class="form-control" required>
                                        </div>
                                        <div class="col-md-6 mt-3 mt-md-0">
                                            <label class="form-label fw-bold" style="color: var(--vosges-roche);">Nom</label>
                                            <input v-model="nom" type="text" class="form-control" required>
                                        </div>
                                    </div>

                                    <div class="mb-3">
                                        <label class="form-label fw-bold" style="color: var(--vosges-roche);">Adresse Email</label>
                                        <input v-model="email" type="email" class="form-control" required>
                                    </div>

                                    <div class="mb-4 p-4 mt-4" style="background-color: var(--vosges-brume); border-radius: 8px;">
                                        <label class="form-label fw-bold mb-1" style="color: var(--vosges-sapin);">Changer de mot de passe</label>
                                        <small class="text-muted d-block mb-3">Laissez vide si vous ne souhaitez pas le modifier.</small>
                                        <input v-model="motDePasse" type="password" class="form-control" placeholder="Min. 8 car., 1 maj., 1 chiffre">
                                    </div>

                                    <button class="btn btn-vosges w-100 py-2" type="submit" :disabled="isSaving" style="box-shadow: 0 4px 15px rgba(156, 111, 68, 0.25);">
                                        <span v-if="isSaving" class="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
                                        {{ isSaving ? 'Enregistrement...' : 'Sauvegarder les modifications' }}
                                    </button>
                                </form>
                            </div>
                        </div>
                    </div>
                </div>

            </div>
        </div>
    `
});
