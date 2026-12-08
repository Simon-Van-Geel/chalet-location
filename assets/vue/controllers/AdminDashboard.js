import { defineComponent, ref } from 'vue';
import AdminBookings from './AdminBookings.js';
import AdminMessages from './AdminMessages.js';
import AdminGallery from './AdminGallery.js';
import AdminSeasons from './AdminSeasons.js';
import AdminUsers from './AdminUsers.js';
import AdminBlockDates from './AdminBlockDates.js';
import AdminServices from './AdminServices.js';
import AdminFloors from './AdminFloors.js';
import AdminActivities from "./AdminActivities.js";
import AdminReviews from './AdminReviews.js';

export default defineComponent({
    components: {
        AdminBookings,
        AdminMessages,
        AdminGallery,
        AdminSeasons,
        AdminUsers,
        AdminBlockDates,
        AdminServices,
        AdminFloors,
        AdminActivities,
        AdminReviews,
    },

    setup() {
        const activeTab = ref('bookings');
        return { activeTab };
    },

    template: `
        <div class="container-fluid py-4">
            <h1 class="mb-4" style="color: var(--vosges-sapin); font-family: 'Playfair Display', serif;">
                Tableau de bord Administrateur
            </h1>

            <ul class="nav nav-tabs mb-4">
                <li class="nav-item">
                    <a class="nav-link fw-bold"
                       :class="{ active: activeTab === 'bookings' }"
                       @click.prevent="activeTab = 'bookings'"
                       href="#"
                       :style="activeTab === 'bookings' ? 'color: var(--vosges-sapin); border-bottom: 2px solid var(--vosges-sapin);' : 'color: #6c757d;'">
                         Gestion des Réservations
                    </a>
                </li>
                <li class="nav-item">
                    <a class="nav-link fw-bold"
                       :class="{ active: activeTab === 'messages' }"
                       @click.prevent="activeTab = 'messages'"
                       href="#"
                       :style="activeTab === 'messages' ? 'color: var(--vosges-sapin); border-bottom: 2px solid var(--vosges-sapin);' : 'color: #6c757d;'">
                       Boîte de réception (Messages)
                    </a>
                </li>
                <li class="nav-item">
                    <a class="nav-link fw-bold"
                       :class="{ active: activeTab === 'gallery' }"
                       @click.prevent="activeTab = 'gallery'"
                       href="#"
                       :style="activeTab === 'gallery' ? 'color: var(--vosges-sapin); border-bottom: 2px solid var(--vosges-sapin);' : 'color: #6c757d;'">
                       Galerie Photo
                    </a>
                </li>
                <li class="nav-item">
                    <a class="nav-link fw-bold"
                       :class="{ active: activeTab === 'seasons' }"
                       @click.prevent="activeTab = 'seasons'"
                       href="#"
                       :style="activeTab === 'seasons' ? 'color: var(--vosges-sapin); border-bottom: 2px solid var(--vosges-sapin);' : 'color: #6c757d;'">
                       Gestion des Saisons
                    </a>
                </li>
                <li class="nav-item">
                    <a class="nav-link fw-bold"
                       :class="{ active: activeTab === 'users' }"
                       @click.prevent="activeTab = 'users'"
                       href="#"
                       :style="activeTab === 'users' ? 'color: var(--vosges-sapin); border-bottom: 2px solid var(--vosges-sapin);' : 'color: #6c757d;'">
                       Gestion des Comptes
                    </a>
                </li> <!-- CORRECTION ICI : la balise li est maintenant bien fermée -->
                <li class="nav-item">
                    <a class="nav-link fw-bold"
                       :class="{ active: activeTab === 'block_dates' }"
                       @click.prevent="activeTab = 'block_dates'"
                       href="#"
                       :style="activeTab === 'block_dates' ? 'color: var(--vosges-sapin); border-bottom: 2px solid var(--vosges-sapin);' : 'color: #6c757d;'">
                       Bloquer des Dates
                    </a>
                </li>
                <li class="nav-item">
                    <a class="nav-link fw-bold"
                       :class="{ active: activeTab === 'services' }"
                       @click.prevent="activeTab = 'services'"
                       href="#"
                       :style="activeTab === 'services' ? 'color: var(--vosges-sapin); border-bottom: 2px solid var(--vosges-sapin);' : 'color: #6c757d;'">
                       Services additionnels
                    </a>
                </li>
                <li class="nav-item">
                    <a class="nav-link fw-bold"
                       :class="{ active: activeTab === 'floors' }"
                       @click.prevent="activeTab = 'floors'"
                       href="#"
                       :style="activeTab === 'floors' ? 'color: var(--vosges-sapin); border-bottom: 2px solid var(--vosges-sapin);' : 'color: #6c757d;'">
                       Formules & Tarifs
                    </a>
                </li>
                <li class="nav-item">
                    <a class="nav-link fw-bold"
                       :class="{ active: activeTab === 'activities' }"
                       @click.prevent="activeTab = 'activities'"
                       href="#"
                       :style="activeTab === 'activities' ? 'color: var(--vosges-sapin); border-bottom: 2px solid var(--vosges-sapin);' : 'color: #6c757d;'">
                       Activités
                    </a>
                </li>
                <li class="nav-item">
                    <a class="nav-link fw-bold"
                       :class="{ active: activeTab === 'reviews' }"
                       @click.prevent="activeTab = 'reviews'"
                       href="#"
                       :style="activeTab === 'reviews' ? 'color: var(--vosges-sapin); border-bottom: 2px solid var(--vosges-sapin);' : 'color: #6c757d;'">
                       Avis Clients
                    </a>
                </li>
            </ul>

            <div class="p-2">
                <AdminBookings v-if="activeTab === 'bookings'" />
                <AdminMessages v-if="activeTab === 'messages'" />
                <AdminGallery v-if="activeTab === 'gallery'" />
                <AdminSeasons v-if="activeTab === 'seasons'" />
                <AdminUsers v-if="activeTab === 'users'" />
                <AdminBlockDates v-if="activeTab === 'block_dates'" />
                <AdminServices v-if="activeTab === 'services'" />
                <AdminFloors v-if="activeTab === 'floors'" />
                <AdminActivities v-if="activeTab === 'activities'" />
                <AdminReviews v-if="activeTab === 'reviews'" />
            </div>
        </div>
    `
});
